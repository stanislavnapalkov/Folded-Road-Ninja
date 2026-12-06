import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { STAGES } from './stages';
import { PlayStyle, RankTitle, SavedStageRecord, ScoreboardEntry } from './types';

const SCOREBOARD_COLLECTION = 'scoreboard';
const LEGACY_LOCAL_RUNS_KEY = 'folded_road_ninja_local_runs_v1';
const LOCAL_RUNS_KEY = 'folded_road_ninja_local_runs_v2';
const ADMIN_EMAIL = 'st.napalkoff@gmail.com';
const VALID_RANKS = new Set<RankTitle>(Object.values(RankTitle));
const attemptedLegacyDeletes = new Set<string>();

function clearLegacyLocalRuns(): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(LEGACY_LOCAL_RUNS_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

clearLegacyLocalRuns();

function clampInt(value: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function clampNumber(value: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeCallsign(name: string): string {
  const clean = name.trim().slice(0, 24);
  return clean.length > 0 ? clean : 'Folded Shinobi';
}

function parseTimestampIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value.slice(0, 40);
  return '';
}

export function deriveStageRecords(
  entries: ScoreboardEntry[],
): Record<number, SavedStageRecord> {
  const records: Record<number, SavedStageRecord> = {};
  for (const entry of entries) {
    if (!entry.victory) continue;
    const prev = records[entry.stageId];
    if (!prev || entry.score > prev.bestScore) {
      records[entry.stageId] = {
        bestScore: entry.score,
        bestRank: entry.rank,
      };
    }
  }
  return records;
}

export interface DominantStyleSummary {
  style: PlayStyle;
  ghostPoints: number;
  shadowPoints: number;
  bladePoints: number;
}

export function getPlayerRuns(
  cloudEntries: ScoreboardEntry[],
  localRuns: ScoreboardEntry[],
  userId: string | null,
): ScoreboardEntry[] {
  const cloudMine = userId ? cloudEntries.filter((e) => e.authorId === userId) : [];
  const cloudIds = new Set(cloudMine.map((e) => e.id));
  const unsyncedOrGuestLocal = localRuns.filter(
    (r) => !r.cloudEntryId || !cloudIds.has(r.cloudEntryId),
  );
  return [...cloudMine, ...unsyncedOrGuestLocal].sort((a, b) => {
    if (a.victory !== b.victory) return a.victory ? -1 : 1;
    return b.score - a.score;
  });
}

export function computeDominantPlayStyle(entries: ScoreboardEntry[]): DominantStyleSummary {
  let ghostPoints = 0;
  let shadowPoints = 0;
  let bladePoints = 0;

  for (const entry of entries) {
    ghostPoints += entry.ghostPoints;
    shadowPoints += entry.shadowPoints;
    bladePoints += entry.bladePoints;
  }

  let style = PlayStyle.Blade;
  if (ghostPoints > 0 && ghostPoints >= shadowPoints && ghostPoints >= bladePoints) {
    style = PlayStyle.Ghost;
  } else if (shadowPoints > 0 && shadowPoints >= bladePoints) {
    style = PlayStyle.Shadow;
  }

  return { style, ghostPoints, shadowPoints, bladePoints };
}

export function loadLocalRuns(): ScoreboardEntry[] {
  clearLegacyLocalRuns();
  try {
    const raw = window.localStorage.getItem(LOCAL_RUNS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const valid: ScoreboardEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      if (typeof row.id !== 'string' || !row.id.trim()) continue;
      const stageId = Number(row.stageId);
      const matchedStage = STAGES.find((s) => s.id === stageId);
      if (!matchedStage) continue;

      const rank = VALID_RANKS.has(row.rank as RankTitle)
        ? (row.rank as RankTitle)
        : RankTitle.Blade;

      valid.push({
        id: row.id.slice(0, 64),
        authorId: 'local',
        cloudEntryId:
          typeof row.cloudEntryId === 'string' && row.cloudEntryId.trim()
            ? row.cloudEntryId.slice(0, 128)
            : undefined,
        playerName:
          typeof row.playerName === 'string' && row.playerName.trim()
            ? row.playerName.trim().slice(0, 24)
            : 'Folded Shinobi',
        stageId: matchedStage.id,
        stageName: matchedStage.name,
        victory: Boolean(row.victory),
        score: clampInt(Number(row.score), 0, 10_000_000),
        ghostPoints: clampInt(Number(row.ghostPoints), 0, 10_000_000),
        shadowPoints: clampInt(Number(row.shadowPoints), 0, 10_000_000),
        bladePoints: clampInt(Number(row.bladePoints), 0, 10_000_000),
        rank,
        maxCombo: clampInt(Number(row.maxCombo), 0, 9999),
        elapsedSeconds: clampNumber(Number(row.elapsedSeconds), 0, 86400),
        unbrokenShrine: Boolean(row.unbrokenShrine),
        recordedAt: typeof row.recordedAt === 'string' ? row.recordedAt.slice(0, 40) : '',
      });
    }
    return valid.slice(0, 30);
  } catch {
    return [];
  }
}

export function recordLocalRun(
  entry: Omit<ScoreboardEntry, 'id' | 'authorId' | 'recordedAt'>,
  cloudEntryId?: string,
): ScoreboardEntry {
  const full: ScoreboardEntry = {
    ...entry,
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    authorId: 'local',
    cloudEntryId,
    playerName: sanitizeCallsign(entry.playerName),
    recordedAt: new Date().toISOString(),
  };

  try {
    const current = loadLocalRuns();
    current.push(full);
    current.sort((a, b) => {
      if (a.victory !== b.victory) return a.victory ? -1 : 1;
      return b.score - a.score;
    });
    window.localStorage.setItem(LOCAL_RUNS_KEY, JSON.stringify(current.slice(0, 30)));
  } catch {
    // Ignore storage quota errors
  }

  return full;
}

export function markLocalRunSynced(localId: string, cloudEntryId: string): ScoreboardEntry[] {
  try {
    const current = loadLocalRuns();
    const target = current.find((r) => r.id === localId);
    if (target) {
      target.cloudEntryId = cloudEntryId;
      window.localStorage.setItem(LOCAL_RUNS_KEY, JSON.stringify(current));
    }
    return current;
  } catch {
    return loadLocalRuns();
  }
}

export function renameLocalRun(localId: string, playerName: string): ScoreboardEntry[] {
  const clean = sanitizeCallsign(playerName);
  try {
    const current = loadLocalRuns();
    const target = current.find((r) => r.id === localId);
    if (target) {
      target.playerName = clean;
      window.localStorage.setItem(LOCAL_RUNS_KEY, JSON.stringify(current));
    }
    return current;
  } catch {
    return loadLocalRuns();
  }
}

export function renameAllLocalRuns(playerName: string): ScoreboardEntry[] {
  const clean = sanitizeCallsign(playerName);
  try {
    const current = loadLocalRuns().map((r) => ({ ...r, playerName: clean }));
    window.localStorage.setItem(LOCAL_RUNS_KEY, JSON.stringify(current));
    return current;
  } catch {
    return loadLocalRuns();
  }
}

async function purgeLegacyScoreboardDocs(docsToDelete: { id: string; authorId: string }[]) {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || docsToDelete.length === 0) return;
  const isAdmin = currentUser.email === ADMIN_EMAIL;

  for (const item of docsToDelete) {
    if (attemptedLegacyDeletes.has(item.id)) continue;
    if (!isAdmin && item.authorId !== currentUser.uid) continue;
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(item.id)) continue;
    attemptedLegacyDeletes.add(item.id);
    try {
      await deleteDoc(doc(db, SCOREBOARD_COLLECTION, item.id));
    } catch {
      // Ignore individual legacy delete errors so live snapshot subscription stays healthy
    }
  }
}

export async function purgeLegacyScoreboardCollection(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  try {
    const q = query(
      collection(db, SCOREBOARD_COLLECTION),
      where('score', '>=', 0),
      limit(200),
    );
    const snap = await getDocs(q);
    const docsToDelete: { id: string; authorId: string }[] = [];
    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      if (!docSnap.id.startsWith('v2_') || data.victory !== true) {
        const authorId = typeof data.authorId === 'string' ? data.authorId : '';
        docsToDelete.push({ id: docSnap.id, authorId });
      }
    }
    await purgeLegacyScoreboardDocs(docsToDelete);
  } catch {
    // Ignore errors during background cleanup
  }
}

export function subscribeGlobalScoreboard(
  onData: (entries: ScoreboardEntry[], records: Record<number, SavedStageRecord>) => void,
  onError?: (err: Error) => void,
): () => void {
  const q = query(
    collection(db, SCOREBOARD_COLLECTION),
    where('score', '>=', 0),
    orderBy('score', 'desc'),
    limit(60),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const parsed: ScoreboardEntry[] = [];
      const docsToPurge: { id: string; authorId: string }[] = [];

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        const authorId = typeof data.authorId === 'string' ? data.authorId : '';

        // Purge legacy pre-reset docs and any Fallen (non-victory) entries from Global Top
        if (!docSnap.id.startsWith('v2_') || data.victory !== true) {
          docsToPurge.push({ id: docSnap.id, authorId });
          continue;
        }

        const stageId = Number(data.stageId);
        const matchedStage = STAGES.find((s) => s.id === stageId);
        if (!matchedStage) continue;

        const rank = VALID_RANKS.has(data.rank as RankTitle)
          ? (data.rank as RankTitle)
          : RankTitle.Blade;

        parsed.push({
          id: docSnap.id,
          authorId,
          playerName:
            typeof data.playerName === 'string' && data.playerName.trim()
              ? data.playerName.trim().slice(0, 24)
              : 'Folded Shinobi',
          stageId: matchedStage.id,
          stageName: matchedStage.name,
          victory: true,
          score: clampInt(Number(data.score), 0, 10_000_000),
          ghostPoints: clampInt(Number(data.ghostPoints), 0, 10_000_000),
          shadowPoints: clampInt(Number(data.shadowPoints), 0, 10_000_000),
          bladePoints: clampInt(Number(data.bladePoints), 0, 10_000_000),
          rank,
          maxCombo: clampInt(Number(data.maxCombo), 0, 9999),
          elapsedSeconds: clampNumber(Number(data.elapsedSeconds), 0, 86400),
          unbrokenShrine: Boolean(data.unbrokenShrine),
          recordedAt: parseTimestampIso(data.createdAt),
        });
      }

      if (docsToPurge.length > 0) {
        void purgeLegacyScoreboardDocs(docsToPurge);
      }

      parsed.sort((a, b) => b.score - a.score);

      onData(parsed, deriveStageRecords(parsed));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, SCOREBOARD_COLLECTION);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

function buildScoreboardPayload(
  entry: Omit<ScoreboardEntry, 'id' | 'authorId' | 'recordedAt' | 'cloudEntryId'>,
  authorId: string,
) {
  const matchedStage = STAGES.find((s) => s.id === entry.stageId) ?? STAGES[0];
  const validRank = VALID_RANKS.has(entry.rank) ? entry.rank : RankTitle.Blade;

  return {
    authorId,
    playerName: sanitizeCallsign(entry.playerName),
    stageId: matchedStage.id,
    stageName: matchedStage.name,
    victory: Boolean(entry.victory),
    score: clampInt(entry.score, 0, 10_000_000),
    ghostPoints: clampInt(entry.ghostPoints, 0, 10_000_000),
    shadowPoints: clampInt(entry.shadowPoints, 0, 10_000_000),
    bladePoints: clampInt(entry.bladePoints, 0, 10_000_000),
    rank: validRank,
    maxCombo: clampInt(entry.maxCombo, 0, 9999),
    elapsedSeconds: clampNumber(entry.elapsedSeconds, 0, 86400),
    unbrokenShrine: Boolean(entry.unbrokenShrine),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function submitScoreboardEntry(
  entry: Omit<ScoreboardEntry, 'id' | 'authorId' | 'recordedAt' | 'cloudEntryId'>,
): Promise<string> {
  if (!entry.victory) {
    throw new Error('Fallen runs are recorded locally only and not posted globally.');
  }
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Sign in with a verified Google account to publish scores.');
  }

  const entryId = `v2_run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${SCOREBOARD_COLLECTION}/${entryId}`;
  const payload = buildScoreboardPayload(entry, currentUser.uid);

  try {
    await setDoc(doc(db, SCOREBOARD_COLLECTION, entryId), payload);
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function submitGuestScoreboardEntry(
  entry: Omit<ScoreboardEntry, 'id' | 'authorId' | 'recordedAt' | 'cloudEntryId'>,
): Promise<string> {
  if (!entry.victory) {
    throw new Error('Fallen runs are recorded locally only and not posted globally.');
  }
  const currentUser = auth.currentUser;
  if (currentUser && currentUser.emailVerified) {
    return submitScoreboardEntry(entry);
  }

  const randomSuffix = Math.random().toString(36).slice(2, 8).replace(/[^a-zA-Z0-9]/g, '0') || 'a1';
  const entryId = `v2_guest_${Date.now()}_${randomSuffix}`;
  const docPath = `${SCOREBOARD_COLLECTION}/${entryId}`;
  const payload = buildScoreboardPayload(entry, 'guest');

  try {
    await setDoc(doc(db, SCOREBOARD_COLLECTION, entryId), payload);
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function renameScoreboardEntry(
  entryId: string,
  playerName: string,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Sign in with a verified Google account to update your scoreboard name.');
  }
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(entryId)) return;

  const docPath = `${SCOREBOARD_COLLECTION}/${entryId}`;
  try {
    await updateDoc(doc(db, SCOREBOARD_COLLECTION, entryId), {
      playerName: sanitizeCallsign(playerName),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function renameUserScoreboardEntries(
  entryIds: string[],
  playerName: string,
): Promise<void> {
  const clean = sanitizeCallsign(playerName);
  const uniqueIds = Array.from(
    new Set(entryIds.filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id))),
  );
  if (uniqueIds.length === 0) return;
  await Promise.all(uniqueIds.map((id) => renameScoreboardEntry(id, clean)));
}

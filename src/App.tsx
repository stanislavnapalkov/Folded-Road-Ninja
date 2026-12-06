import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { RotateCw } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHud } from './components/GameHud';
import { PauseHelpModal, ResultsOverlay } from './components/ResultsOverlay';
import { ScoreboardModal } from './components/ScoreboardModal';
import { SplashScreen } from './components/SplashScreen';
import { TouchControls } from './components/TouchControls';
import { auth, signInWithGoogle, signOutUser } from './firebase';
import { soundEngine } from './game/audio';
import { FoldedRoadEngine } from './game/engine';

const FIRST_RUN_AUTH_RESET_KEY = 'folded_road_ninja_auth_init_v1';
import {
  computeDominantPlayStyle,
  getPlayerRuns,
  loadLocalRuns,
  markLocalRunSynced,
  purgeLegacyScoreboardCollection,
  recordLocalRun,
  sanitizeCallsign,
  submitGuestScoreboardEntry,
  submitScoreboardEntry,
  subscribeGlobalScoreboard,
} from './game/scoreboardService';
import {
  loadCallsign,
  loadMouseSensitivity,
  saveCallsign,
  saveMouseSensitivity,
  STAGES,
} from './game/stages';
import {
  FloatingCallout,
  GameScreen,
  HudSnapshot,
  SavedStageRecord,
  ScoreboardEntry,
  StageResult,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  stageId: 1,
  stageName: STAGES[0].name,
  stageGoal: STAGES[0].goal,
  waveIndex: 0,
  totalWaves: STAGES[0].waves.length,
  waveTitle: STAGES[0].waves[0].title,
  waveBanner: null,
  enemiesRemaining: 0,
  threats: [],
  shrineHp: STAGES[0].shrineMaxHp,
  shrineMaxHp: STAGES[0].shrineMaxHp,
  playerHp: 3,
  playerMaxHp: 3,
  shurikenAmmo: 6,
  maxShurikenAmmo: 6,
  smokeCooldown: 0,
  smokeMaxCooldown: 14,
  smokeActiveTimer: 0,
  bossHp: null,
  bossMaxHp: null,
  bossName: null,
  elapsedSeconds: 0,
  score: {
    total: 0,
    ghostPoints: 0,
    shadowPoints: 0,
    bladePoints: 0,
    unfolds: 0,
    cuts: 0,
    shurikenPins: 0,
    combo: 0,
    maxCombo: 0,
    shrineDamageTaken: 0,
    playerHitsTaken: 0,
  },
  slashComboStep: 0,
  aimOnTarget: false,
  tackleCooldown: 0,
  tackleMaxCooldown: 1.6,
  tackleActive: false,
  jumpCount: 0,
  crouching: false,
  ukemiActive: false,
  runStamina: 3.0,
  runMaxStamina: 3.0,
  runActive: false,
  runExhausted: false,
  pointerLocked: false,
  endingState: null,
  modelSource: 'fallback',
  modelStatusText: 'Loading /folded-road-ninja.glb…',
  foundBones: [],
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FoldedRoadEngine | null>(null);

  const [screen, setScreen] = useState<GameScreen>(GameScreen.Splash);
  const [selectedStageId, setSelectedStageId] = useState<number>(1);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [callouts, setCallouts] = useState<FloatingCallout[]>([]);
  const [result, setResult] = useState<StageResult | null>(null);
  const [muted, setMuted] = useState<boolean>(false);
  const [helpMode, setHelpMode] = useState<'pause' | 'help' | null>(null);
  const [mouseSensitivity, setMouseSensitivity] = useState<number>(() => loadMouseSensitivity());
  const [showScoreboard, setShowScoreboard] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  // Firebase Auth & Cloud Scoreboard state
  const [user, setUser] = useState<User | null>(null);
  const [scoreboardEntries, setScoreboardEntries] = useState<ScoreboardEntry[]>([]);
  const [localRuns, setLocalRuns] = useState<ScoreboardEntry[]>(() => loadLocalRuns());
  const [records, setRecords] = useState<Record<number, SavedStageRecord>>({});
  const [scoreboardLoading, setScoreboardLoading] = useState<boolean>(true);
  const [scoreboardError, setScoreboardError] = useState<string | null>(null);
  const [postingToCloud, setPostingToCloud] = useState<boolean>(false);

  const dominantStyle = useMemo(
    () =>
      computeDominantPlayStyle(
        getPlayerRuns(scoreboardEntries, localRuns, user?.uid ?? null),
      ),
    [scoreboardEntries, localRuns, user?.uid],
  );

  // Mobile landscape-only detection
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  });
  const [isPortrait, setIsPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerHeight > window.innerWidth;
  });

  const screenRef = useRef<GameScreen>(screen);
  screenRef.current = screen;
  const recordsRef = useRef<Record<number, SavedStageRecord>>(records);
  recordsRef.current = records;

  useEffect(() => {
    const updateOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  // Auto-pause active play if a mobile device rotates to portrait
  useEffect(() => {
    if (!touchEnabled) return;
    if (isPortrait && screenRef.current === GameScreen.Playing) {
      engineRef.current?.setPaused(true);
    } else if (!isPortrait && screenRef.current === GameScreen.Playing) {
      engineRef.current?.setPaused(false);
    }
  }, [touchEnabled, isPortrait]);

  // Firebase Auth listener (first run always opens logged out with Sign in visible)
  useEffect(() => {
    let active = true;
    const needsInitialSignOut =
      typeof window !== 'undefined' && !window.localStorage.getItem(FIRST_RUN_AUTH_RESET_KEY);
    let resetting = false;

    if (needsInitialSignOut) {
      resetting = true;
      void signOutUser()
        .then(() => {
          try {
            window.localStorage.setItem(FIRST_RUN_AUTH_RESET_KEY, '1');
          } catch {
            // Ignore storage errors
          }
        })
        .catch(() => {
          // Ignore sign-out errors on fresh start
        })
        .finally(() => {
          resetting = false;
          if (active) {
            setUser(auth.currentUser);
          }
        });
    }

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (resetting && nextUser) return;
      setUser(nextUser);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // On verified sign-in: purge pre-reset legacy cloud entries and sync any unsynced local runs to DB
  useEffect(() => {
    if (!user || !user.emailVerified) return;

    let cancelled = false;
    void purgeLegacyScoreboardCollection();

    const syncPendingRuns = async () => {
      const pending = loadLocalRuns().filter((r) => !r.cloudEntryId && r.victory);
      if (pending.length === 0) return;

      for (const run of pending) {
        if (cancelled) break;
        try {
          const entryId = await submitScoreboardEntry({
            playerName: sanitizeCallsign(run.playerName || user.displayName || loadCallsign()),
            stageId: run.stageId,
            stageName: run.stageName,
            victory: run.victory,
            score: run.score,
            ghostPoints: run.ghostPoints,
            shadowPoints: run.shadowPoints,
            bladePoints: run.bladePoints,
            rank: run.rank,
            maxCombo: run.maxCombo,
            elapsedSeconds: run.elapsedSeconds,
            unbrokenShrine: run.unbrokenShrine,
          });
          if (!cancelled) {
            setLocalRuns(markLocalRunSynced(run.id, entryId));
          }
        } catch (err) {
          console.error('Failed to sync pending run after sign-in:', err);
        }
      }
    };

    void syncPendingRuns();

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Live Firestore global scoreboard subscription
  useEffect(() => {
    setScoreboardLoading(true);
    setScoreboardError(null);
    const unsub = subscribeGlobalScoreboard(
      (entries, nextRecords) => {
        setScoreboardEntries(entries);
        setRecords(nextRecords);
        setScoreboardLoading(false);
        setScoreboardError(null);
      },
      (err) => {
        setScoreboardLoading(false);
        setScoreboardError(err.message);
      },
    );
    return () => unsub();
  }, []);

  const pushCallout = useCallback((c: FloatingCallout) => {
    setCallouts((prev) => [...prev.slice(-8), c]);
    window.setTimeout(() => {
      setCallouts((prev) => prev.filter((item) => item.id !== c.id));
    }, 950);
  }, []);

  const uploadStageResult = useCallback(
    async (
      stageResult: StageResult,
      callsignName: string,
      localRunId?: string,
      rethrowOnError = false,
    ): Promise<string | undefined> => {
      if (!stageResult.victory || !auth.currentUser || !auth.currentUser.emailVerified) return undefined;
      setPostingToCloud(true);
      try {
        const unbrokenShrine = stageResult.score.shrineDamageTaken === 0;
        const entryId = await submitScoreboardEntry({
          playerName: callsignName,
          stageId: stageResult.stageId,
          stageName: stageResult.stageName,
          victory: stageResult.victory,
          score: stageResult.score.total,
          ghostPoints: stageResult.score.ghostPoints,
          shadowPoints: stageResult.score.shadowPoints,
          bladePoints: stageResult.score.bladePoints,
          rank: stageResult.rank,
          maxCombo: stageResult.score.maxCombo,
          elapsedSeconds: stageResult.elapsedSeconds,
          unbrokenShrine,
        });
        if (localRunId) {
          setLocalRuns(markLocalRunSynced(localRunId, entryId));
        }
        setResult((prev) =>
          prev && prev.stageId === stageResult.stageId
            ? { ...prev, entryId, savedToCloud: true }
            : prev,
        );
        return entryId;
      } catch (err) {
        console.error('Failed to publish scoreboard entry:', err);
        if (rethrowOnError) {
          throw err;
        }
        return undefined;
      } finally {
        setPostingToCloud(false);
      }
    },
    [],
  );

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new FoldedRoadEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onCallout: pushCallout,
      onStageEnd: (stageResult) => {
        const prevBest = recordsRef.current[stageResult.stageId];
        const isNewBest =
          stageResult.victory && (!prevBest || stageResult.score.total > prevBest.bestScore);
        const enriched: StageResult = {
          ...stageResult,
          isNewBest,
          savedLocally: false,
          savedToCloud: false,
        };
        setResult(enriched);
        setScreen(stageResult.victory ? GameScreen.StageClear : GameScreen.Defeat);

        if (auth.currentUser && auth.currentUser.emailVerified) {
          const signedInName = sanitizeCallsign(auth.currentUser.displayName || loadCallsign());
          if (stageResult.victory) {
            void uploadStageResult(enriched, signedInName).then((entryId) => {
              if (!entryId) {
                const fallbackLocal = recordLocalRun({
                  playerName: signedInName,
                  stageId: stageResult.stageId,
                  stageName: stageResult.stageName,
                  victory: stageResult.victory,
                  score: stageResult.score.total,
                  ghostPoints: stageResult.score.ghostPoints,
                  shadowPoints: stageResult.score.shadowPoints,
                  bladePoints: stageResult.score.bladePoints,
                  rank: stageResult.rank,
                  maxCombo: stageResult.score.maxCombo,
                  elapsedSeconds: stageResult.elapsedSeconds,
                  unbrokenShrine: stageResult.score.shrineDamageTaken === 0,
                });
                setLocalRuns(loadLocalRuns());
                setResult((prev) =>
                  prev && prev.stageId === stageResult.stageId
                    ? { ...prev, localRunId: fallbackLocal.id, savedLocally: true }
                    : prev,
                );
              }
            });
          } else {
            // Fallen runs stay in local history only — never recorded in global database
            const localEntry = recordLocalRun({
              playerName: signedInName,
              stageId: stageResult.stageId,
              stageName: stageResult.stageName,
              victory: false,
              score: stageResult.score.total,
              ghostPoints: stageResult.score.ghostPoints,
              shadowPoints: stageResult.score.shadowPoints,
              bladePoints: stageResult.score.bladePoints,
              rank: stageResult.rank,
              maxCombo: stageResult.score.maxCombo,
              elapsedSeconds: stageResult.elapsedSeconds,
              unbrokenShrine: stageResult.score.shrineDamageTaken === 0,
            });
            setLocalRuns(loadLocalRuns());
            setResult((prev) =>
              prev && prev.stageId === stageResult.stageId
                ? { ...prev, localRunId: localEntry.id, savedLocally: true, savedToCloud: false }
                : prev,
            );
          }
        }
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [pushCallout, uploadStageResult]);

  // Escape or P toggles pause during active play (blocked during 3s ending sequence)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (showScoreboard && e.code === 'Escape') {
          setShowScoreboard(false);
          return;
        }
        if (hud.endingState !== null) return;
        if (screenRef.current === GameScreen.Playing) {
          engineRef.current?.setPaused(true);
          setHelpMode('pause');
          setScreen(GameScreen.Paused);
        } else if (screenRef.current === GameScreen.Paused) {
          engineRef.current?.setPaused(false);
          setHelpMode(null);
          setScreen(GameScreen.Playing);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showScoreboard, hud.endingState]);

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google Sign-In failed:', err);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
    } catch (err) {
      console.error('Sign-Out failed:', err);
    }
  }, []);

  const handlePublishAfterSignIn = useCallback(
    async (callsign: string) => {
      if (!result || !result.victory) return;
      if (!auth.currentUser) {
        await signInWithGoogle();
      }
      if (!auth.currentUser || !auth.currentUser.emailVerified) {
        throw new Error('Google sign-in with verified email is required to post scores.');
      }
      const cleanName = sanitizeCallsign(callsign || auth.currentUser.displayName || loadCallsign());
      await uploadStageResult(result, cleanName, result.localRunId, true);
    },
    [result, uploadStageResult],
  );

  const handleSaveLocalRun = useCallback(
    async (callsignName: string) => {
      if (!result || result.savedLocally) return;
      const cleanName = sanitizeCallsign(callsignName);
      saveCallsign(cleanName);

      const payload = {
        playerName: cleanName,
        stageId: result.stageId,
        stageName: result.stageName,
        victory: result.victory,
        score: result.score.total,
        ghostPoints: result.score.ghostPoints,
        shadowPoints: result.score.shadowPoints,
        bladePoints: result.score.bladePoints,
        rank: result.rank,
        maxCombo: result.score.maxCombo,
        elapsedSeconds: result.elapsedSeconds,
        unbrokenShrine: result.score.shrineDamageTaken === 0,
      };

      if (!result.victory) {
        // Fallen runs are stored only in local storage, never in global database
        const localEntry = recordLocalRun(payload);
        setLocalRuns(loadLocalRuns());
        setResult((prev) =>
          prev
            ? {
                ...prev,
                localRunId: localEntry.id,
                savedLocally: true,
                savedToCloud: false,
              }
            : prev,
        );
        return;
      }

      const entryId = await submitGuestScoreboardEntry(payload);
      const localEntry = recordLocalRun(payload, entryId);
      setLocalRuns(loadLocalRuns());
      setResult((prev) =>
        prev
          ? {
              ...prev,
              entryId,
              localRunId: localEntry.id,
              savedLocally: true,
              savedToCloud: true,
            }
          : prev,
      );
    },
    [result],
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleChangeMouseSensitivity = useCallback((value: number) => {
    const saved = saveMouseSensitivity(value);
    setMouseSensitivity(saved);
    engineRef.current?.setMouseSensitivity(saved);
  }, []);

  const handleStartGame = useCallback(
    (stageId: number) => {
      if (touchEnabled) {
        const orientation = window.screen?.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        orientation?.lock?.('landscape').catch(() => {});
      }
      setSelectedStageId(stageId);
      setResult(null);
      setHelpMode(null);
      setCallouts([]);
      setScreen(GameScreen.Playing);
      engineRef.current?.startStage(stageId);
    },
    [touchEnabled],
  );

  const handlePause = useCallback(() => {
    if (hud.endingState !== null) return;
    engineRef.current?.setPaused(true);
    setHelpMode('pause');
    setScreen(GameScreen.Paused);
  }, [hud.endingState]);

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
    setHelpMode(null);
    setScreen(GameScreen.Playing);
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.stopToTitle();
    setResult(null);
    setHelpMode(null);
    setCallouts([]);
    setScreen(GameScreen.Splash);
  }, []);

  const handleNextStage = useCallback(() => {
    if (!result) return;
    const nextId = Math.min(STAGES.length, result.stageId + 1);
    handleStartGame(nextId);
  }, [result, handleStartGame]);

  const handleLoadGlbUrl = useCallback((url: string) => {
    engineRef.current?.loadGlbUrl(url);
  }, []);

  const handleLoadGlbFile = useCallback((file: File) => {
    engineRef.current?.loadGlbFile(file);
  }, []);

  return (
    <ErrorBoundary>
      <main className="relative w-full h-dvh overflow-hidden bg-[#e9dfc8] select-none">
        {/* Isolated WebGL Canvas Container */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />

        {/* Splash Screen */}
        <SplashScreen
          open={screen === GameScreen.Splash}
          selectedStageId={selectedStageId}
          onSelectStage={setSelectedStageId}
          onStartGame={handleStartGame}
          onOpenScoreboard={() => {
            setShowScoreboard(true);
          }}
          records={records}
          user={user}
          dominantStyle={dominantStyle}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          muted={muted}
          onToggleMute={handleToggleMute}
          touchEnabled={touchEnabled}
          onToggleTouch={() => setTouchEnabled((v) => !v)}
          modelSource={hud.modelSource}
          modelStatusText={hud.modelStatusText}
          foundBones={hud.foundBones}
          onLoadGlbUrl={handleLoadGlbUrl}
          onLoadGlbFile={handleLoadGlbFile}
        />

        {/* Active HUD */}
        {(screen === GameScreen.Playing || screen === GameScreen.Paused) && (
          <GameHud
            hud={hud}
            callouts={callouts}
            muted={muted}
            onToggleMute={handleToggleMute}
            onPause={handlePause}
            touchEnabled={touchEnabled}
            onTriggerShuriken={() => engineRef.current?.triggerShuriken()}
            onTriggerTackle={() => engineRef.current?.triggerTackle()}
            onTriggerSmoke={() => engineRef.current?.triggerSmoke()}
          />
        )}

        {/* Touch Controls Overlay (Landscape-optimized, hidden smoothly during 3s ending) */}
        {screen === GameScreen.Playing && touchEnabled && !isPortrait && (
          <TouchControls
            hud={hud}
            onMove={(x, z) => engineRef.current?.setTouchMove(x, z)}
            onJump={() => engineRef.current?.triggerJump()}
            onUkemy={() => engineRef.current?.triggerUkemy()}
            onTackle={() => engineRef.current?.triggerTackle()}
            onShuriken={() => engineRef.current?.triggerShuriken()}
            onSlash={() => engineRef.current?.triggerSlash()}
            onSmoke={() => engineRef.current?.triggerSmoke()}
          />
        )}

        {/* Pause / Controls Modal */}
        <PauseHelpModal
          open={screen === GameScreen.Paused && Boolean(helpMode)}
          mode={helpMode}
          stageName={hud.stageName}
          mouseSensitivity={mouseSensitivity}
          onChangeMouseSensitivity={handleChangeMouseSensitivity}
          onResume={handleResume}
          onRestart={() => handleStartGame(hud.stageId)}
          onReturnTitle={handleReturnTitle}
        />

        {/* Victory / Defeat Summary */}
        <ResultsOverlay
          open={(screen === GameScreen.StageClear || screen === GameScreen.Defeat) && Boolean(result)}
          result={result}
          currentUserId={user?.uid ?? null}
          postingToCloud={postingToCloud}
          onPublishAfterSignIn={handlePublishAfterSignIn}
          onSaveLocalRun={handleSaveLocalRun}
          onRetry={() => result && handleStartGame(result.stageId)}
          onNextStage={handleNextStage}
          onReturnTitle={handleReturnTitle}
          onOpenScoreboard={() => {
            setShowScoreboard(true);
          }}
        />

        {/* Cloud Scoreboard Modal */}
        <ScoreboardModal
          open={showScoreboard}
          entries={scoreboardEntries}
          localRuns={localRuns}
          records={records}
          loading={scoreboardLoading}
          errorMessage={scoreboardError}
          currentUserId={user?.uid ?? null}
          currentUserName={user?.displayName ?? null}
          dominantStyle={dominantStyle}
          onClose={() => setShowScoreboard(false)}
        />

        {/* Mobile Landscape-Only Orientation Gate */}
        <div
          aria-hidden={!(touchEnabled && isPortrait)}
          className={`fixed inset-0 z-50 flex items-center justify-center p-6 text-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            touchEnabled && isPortrait
              ? 'bg-[#181411]/96 opacity-100 pointer-events-auto'
              : 'bg-[#181411]/0 opacity-0 pointer-events-none'
          }`}
        >
          <div
            className={`max-w-xs w-full bg-[#211c18] border border-[#e5a93c]/45 rounded-xl p-6 shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              touchEnabled && isPortrait ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
            }`}
          >
            <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-[#c9402b]/20 border border-[#e5a93c]/40 flex items-center justify-center text-[#e5a93c]">
              <RotateCw className="w-6 h-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[#f4efe4]">
              Rotate to Landscape
            </h2>
            <p className="text-xs text-[#cfc5b2] mt-2 leading-relaxed">
              Folded Road Ninja is optimized for landscape mode on mobile. Turn your device
              sideways to play and view the battlefield.
            </p>
          </div>
        </div>

        {/* WebGL Context Lost Recovery Banner */}
        <div
          aria-hidden={!contextLost}
          className={`fixed inset-0 z-40 flex items-center justify-center p-6 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            contextLost
              ? 'bg-[#181411]/92 opacity-100 pointer-events-auto'
              : 'bg-[#181411]/0 opacity-0 pointer-events-none'
          }`}
        >
          <div
            className={`max-w-sm bg-[#211c18] border border-[#c9402b] rounded-xl p-6 text-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              contextLost ? 'scale-100 opacity-100' : 'scale-95 opacity-0'
            }`}
          >
            <h2 className="font-display text-2xl font-bold text-[#f4efe4]">
              Graphics Context Paused
            </h2>
            <p className="text-xs text-[#cfc5b2] mt-2 mb-4">
              Your browser reclaimed WebGL resources. Click below to reload the scene cleanly.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              tabIndex={contextLost ? 0 : -1}
              className="px-4 py-2 rounded-lg bg-[#c9402b] text-[#f4efe4] text-xs font-semibold cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      </main>
    </ErrorBoundary>
  );
}

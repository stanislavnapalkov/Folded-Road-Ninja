import React, { useMemo, useState } from 'react';
import { Globe, Shield, Sparkles, Swords, Trophy, X } from 'lucide-react';
import { DominantStyleSummary, getPlayerRuns } from '../game/scoreboardService';
import { getRankColorClass, STAGES } from '../game/stages';
import { PlayStyle, SavedStageRecord, ScoreboardEntry } from '../game/types';
import { SmoothHeight, usePresence } from './SmoothTransition';

interface ScoreboardModalProps {
  open: boolean;
  entries: ScoreboardEntry[];
  localRuns: ScoreboardEntry[];
  records: Record<number, SavedStageRecord>;
  loading: boolean;
  errorMessage: string | null;
  currentUserId: string | null;
  currentUserName: string | null;
  dominantStyle: DominantStyleSummary;
  onClose: () => void;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  open,
  entries,
  localRuns,
  records,
  loading,
  errorMessage,
  currentUserId,
  currentUserName,
  dominantStyle,
  onClose,
}) => {
  const { shouldRender, isVisible } = usePresence(open, 280);
  const [stageFilter, setStageFilter] = useState<number>(0);
  const [onlyMine, setOnlyMine] = useState<boolean>(false);

  const myRunsList = useMemo(
    () => getPlayerRuns(entries, localRuns, currentUserId),
    [entries, localRuns, currentUserId],
  );

  const globalVictories = useMemo(() => entries.filter((e) => e.victory), [entries]);
  const filteredGlobal = useMemo(
    () => globalVictories.filter((e) => stageFilter === 0 || e.stageId === stageFilter),
    [globalVictories, stageFilter],
  );
  const globalRankById = useMemo(() => {
    const map = new Map<string, number>();
    filteredGlobal.forEach((entry, index) => {
      map.set(entry.id, index + 1);
    });
    return map;
  }, [filteredGlobal]);

  const sourceList = onlyMine ? myRunsList : globalVictories;

  const filtered = useMemo(() => {
    return sourceList.filter((e) => stageFilter === 0 || e.stageId === stageFilter);
  }, [sourceList, stageFilter]);

  if (!shouldRender) return null;

  const renderStyleIcon = () => {
    switch (dominantStyle.style) {
      case PlayStyle.Ghost:
        return <Sparkles className="w-3.5 h-3.5 text-[#e5a93c] shrink-0" />;
      case PlayStyle.Shadow:
        return <Shield className="w-3.5 h-3.5 text-[#a5b4fc] shrink-0" />;
      case PlayStyle.Blade:
      default:
        return <Swords className="w-3.5 h-3.5 text-[#e06a56] shrink-0" />;
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const showCloudError = Boolean(errorMessage && (!onlyMine || currentUserId));
  const showCloudLoading = loading && !onlyMine;

  const contentViewKey = showCloudError && filtered.length === 0
    ? 'error'
    : showCloudLoading
      ? 'loading'
      : filtered.length === 0
        ? `empty-${stageFilter}-${onlyMine}`
        : `table-${stageFilter}-${onlyMine}`;

  return (
    <div
      className={`fixed inset-0 z-40 flex items-start justify-center p-2 sm:p-4 md:p-6 overflow-y-auto transition-[opacity,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible ? 'bg-[#181411]/90 opacity-100' : 'bg-[#181411]/0 opacity-0 pointer-events-none'
      }`}
    >
      <div
        className={`w-full max-w-4xl bg-[#211c18] border border-[#f4efe4]/18 rounded-xl shadow-2xl overflow-hidden my-auto transition-[transform,opacity,max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-[0.96] translate-y-2'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-6 sm:py-4 border-b border-[#f4efe4]/12">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Trophy className="w-5 h-5 text-[#e5a93c] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg sm:text-2xl font-bold text-[#f4efe4] leading-none truncate">
                  Global Shrine Scoreboard
                </h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#e5a93c]/15 text-[10px] font-medium text-[#f4c95d] shrink-0">
                  <Globe className="w-3 h-3" />
                  Cloud
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-[#b8ae9c] mt-0.5 truncate">
                Shared top shinobi records across all players & stages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`grid transition-[grid-template-columns,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                currentUserId
                  ? 'grid-cols-[1fr] opacity-100'
                  : 'grid-cols-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden min-w-0">
                <div
                  title={
                    currentUserId
                      ? `Signed in as ${currentUserName || 'Account'} (${dominantStyle.style}: G ${dominantStyle.ghostPoints} · S ${dominantStyle.shadowPoints} · B ${dominantStyle.bladePoints})`
                      : undefined
                  }
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#f4efe4]/20 bg-[#1a1613] text-[11px] sm:text-xs font-medium text-[#dfd5c3] whitespace-nowrap"
                >
                  {renderStyleIcon()}
                  <span className="whitespace-nowrap">{currentUserName || 'Account'}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close scoreboard"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[#f4efe4]/20 text-[#dfd5c3] hover:bg-[#f4efe4]/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 4-Stage Best Summary Strip */}
        <div className="grid grid-cols-4 gap-1.5 sm:gap-3 p-2.5 sm:p-4 border-b border-[#f4efe4]/10 bg-[#1b1714]">
          {STAGES.map((st) => {
            const rec = records[st.id];
            return (
              <div
                key={st.id}
                className="p-2 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/12 min-w-0"
              >
                <div className="text-[10px] sm:text-[11px] font-mono-nums text-[#e5a93c] truncate">
                  0{st.id} · {st.timeOfDay}
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[#f4efe4] truncate mt-0.5">
                  {st.name}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1 text-[10px] sm:text-xs font-mono-nums">
                  <span className="text-[#f4efe4] font-bold">
                    {rec ? `${rec.bestScore.toLocaleString()}` : '—'}
                  </span>
                  <span
                    className={
                      rec ? `${getRankColorClass(rec.bestRank)} font-semibold` : 'text-[#b8ae9c]'
                    }
                  >
                    {rec ? rec.bestRank : 'Uncleared'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 sm:px-6 sm:py-2.5 border-b border-[#f4efe4]/10 bg-[#1e1a16]">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => setStageFilter(0)}
              className={`px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border transition-colors cursor-pointer ${
                stageFilter === 0
                  ? 'bg-[#c9402b]/25 border-[#c9402b] text-[#f4efe4] font-semibold'
                  : 'border-[#f4efe4]/15 text-[#cfc5b2] hover:bg-[#f4efe4]/10'
              }`}
            >
              All
            </button>
            {STAGES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStageFilter(st.id)}
                className={`px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border transition-colors cursor-pointer ${
                  stageFilter === st.id
                    ? 'bg-[#c9402b]/25 border-[#c9402b] text-[#f4efe4] font-semibold'
                    : 'border-[#f4efe4]/15 text-[#cfc5b2] hover:bg-[#f4efe4]/10'
                }`}
              >
                0{st.id} <span className="hidden sm:inline">{st.name}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => setOnlyMine(false)}
              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                !onlyMine
                  ? 'bg-[#e5a93c]/20 border-[#e5a93c] text-[#f4c95d] font-semibold'
                  : 'border-[#f4efe4]/15 text-[#cfc5b2] hover:bg-[#f4efe4]/10'
              }`}
            >
              Global Top
            </button>
            <button
              type="button"
              onClick={() => setOnlyMine(true)}
              className={`px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                onlyMine
                  ? 'bg-[#e5a93c]/20 border-[#e5a93c] text-[#f4c95d] font-semibold'
                  : 'border-[#f4efe4]/15 text-[#cfc5b2] hover:bg-[#f4efe4]/10'
              }`}
            >
              My Runs
            </button>
          </div>
        </div>

        {/* Runs Table with Smooth Dynamic Height Resizing */}
        <SmoothHeight className="bg-[#1b1714]">
          <div className="max-h-[42dvh] sm:max-h-[320px] overflow-auto bg-[#1b1714]">
            <div key={contentViewKey} className="animate-sign-in">
              {showCloudError && filtered.length === 0 ? (
                <div className="py-8 px-6 text-center text-xs sm:text-sm text-[#e06a56]">
                  Unable to load cloud scoreboard: {errorMessage}
                </div>
              ) : showCloudLoading ? (
                <div className="py-8 px-6 text-center text-xs sm:text-sm text-[#b8ae9c]">
                  Loading global shinobi records…
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-8 px-6 text-center text-xs sm:text-sm text-[#b8ae9c]">
                  {onlyMine
                    ? currentUserId
                      ? 'No local or cloud runs recorded for this filter yet.'
                      : 'No local runs saved on this device for this filter yet. Play a stage or sign in to view your cloud runs.'
                    : 'No completed runs recorded for this filter yet. Defend the shrine road and sign in to claim the top global scroll.'}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-[11px] sm:text-xs">
                  <thead className="sticky top-0 bg-[#211c18] border-b border-[#f4efe4]/12 text-[#b8ae9c]">
                    <tr>
                      <th className="py-2 px-2.5 sm:px-4 font-medium">#</th>
                      <th className="py-2 px-2 sm:px-3 font-medium">Shinobi</th>
                      <th className="py-2 px-2 sm:px-3 font-medium">Stage</th>
                      <th className="py-2 px-2 sm:px-3 font-medium">Mastery</th>
                      <th className="hidden md:table-cell py-2 px-3 font-medium text-right">
                        G / S / B
                      </th>
                      <th className="hidden sm:table-cell py-2 px-2.5 font-medium text-right">
                        Combo
                      </th>
                      <th className="py-2 px-2 sm:px-3 font-medium text-right">Time</th>
                      <th className="py-2 px-2.5 sm:px-4 font-medium text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f4efe4]/8">
                    {filtered.map((item, idx) => {
                      const globalLookupId =
                        item.authorId !== 'local' ? item.id : item.cloudEntryId;
                      const globalRank = globalLookupId
                        ? globalRankById.get(globalLookupId)
                        : undefined;
                      const isGlobalEntry =
                        item.authorId !== 'local' || globalRank !== undefined;

                      return (
                        <tr key={item.id} className="text-[#dfd5c3] hover:bg-[#25201b]">
                          <td className="py-2 px-2.5 sm:px-4 font-mono-nums text-[#e5a93c] font-bold">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2 sm:px-3 font-normal text-[#dfd5c3] max-w-[160px] sm:max-w-[220px]">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{item.playerName}</span>
                              {onlyMine && (
                                <span
                                  className={`text-[10px] font-mono-nums shrink-0 ${
                                    isGlobalEntry ? 'text-[#e5a93c]' : 'text-[#9e9483]'
                                  }`}
                                >
                                  {isGlobalEntry
                                    ? globalRank !== undefined
                                      ? `(Global #${globalRank})`
                                      : '(Global)'
                                    : '(Local)'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-2 sm:px-3 whitespace-nowrap">
                            <span className="font-mono-nums text-[#b8ae9c]">0{item.stageId}</span>{' '}
                            <span className="hidden sm:inline">{item.stageName}</span>
                          </td>
                          <td className="py-2 px-2 sm:px-3 whitespace-nowrap">
                            {item.victory ? (
                              <span className={`${getRankColorClass(item.rank)} font-semibold`}>
                                {item.rank}
                                {item.unbrokenShrine ? ' · Unbroken' : ''}
                              </span>
                            ) : (
                              <span className="text-[#e06a56] font-semibold">Fallen</span>
                            )}
                          </td>
                          <td className="hidden md:table-cell py-2 px-3 text-right font-mono-nums">
                            <span className="text-[#e5a93c]">{item.ghostPoints}</span>
                            <span className="text-[#7c7365]"> / </span>
                            <span className="text-[#a5b4fc]">{item.shadowPoints}</span>
                            <span className="text-[#7c7365]"> / </span>
                            <span className="text-[#e06a56]">{item.bladePoints}</span>
                          </td>
                          <td className="hidden sm:table-cell py-2 px-2.5 text-right font-mono-nums">
                            {item.maxCombo}×
                          </td>
                          <td className="py-2 px-2 sm:px-3 text-right font-mono-nums text-[#b8ae9c]">
                            {formatTime(item.elapsedSeconds)}
                          </td>
                          <td className="py-2 px-2.5 sm:px-4 text-right font-mono-nums font-bold text-[#f4efe4]">
                            {item.score.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </SmoothHeight>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Home, LogIn, Play, RotateCcw, Trophy } from 'lucide-react';
import { sanitizeCallsign } from '../game/scoreboardService';
import { getRankColorClass, loadCallsign, saveCallsign, STAGES } from '../game/stages';
import { StageResult } from '../game/types';
import { SmoothHeight, usePresence } from './SmoothTransition';

interface ResultsOverlayProps {
  open: boolean;
  result: StageResult | null;
  currentUserId: string | null;
  postingToCloud: boolean;
  onPublishAfterSignIn: (callsign: string) => Promise<void>;
  onSaveLocalRun: (callsign: string) => Promise<void>;
  onRetry: () => void;
  onNextStage: () => void;
  onReturnTitle: () => void;
  onOpenScoreboard: (entryId?: string) => void;
}

export const ResultsOverlay: React.FC<ResultsOverlayProps> = ({
  open,
  result,
  currentUserId,
  postingToCloud,
  onPublishAfterSignIn,
  onSaveLocalRun,
  onRetry,
  onNextStage,
  onReturnTitle,
  onOpenScoreboard,
}) => {
  const { shouldRender, isVisible } = usePresence(open && Boolean(result), 280);
  const lastResultRef = useRef<StageResult | null>(result);
  if (result) {
    lastResultRef.current = result;
  }
  const activeResult = result ?? lastResultRef.current;

  const [callsign, setCallsign] = useState<string>(() => loadCallsign());
  const [savingCallsign, setSavingCallsign] = useState<boolean>(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  useEffect(() => {
    setCallsign(loadCallsign());
    setSavingCallsign(false);
    setPublishError(null);
  }, [activeResult?.stageId, activeResult?.entryId, activeResult?.localRunId]);

  if (!shouldRender || !activeResult) return null;

  const hasNextStage = activeResult.stageId < STAGES.length;
  const isSavedLocally = Boolean(activeResult.savedLocally);

  const handleCallsignChange = (value: string) => {
    if (isSavedLocally || savingCallsign || currentUserId) return;
    setCallsign(value);
  };

  const handleSaveCallsign = async () => {
    if (isSavedLocally || savingCallsign || currentUserId) return;
    const clean = sanitizeCallsign(callsign);
    setCallsign(clean);
    saveCallsign(clean);
    setPublishError(null);
    setSavingCallsign(true);
    try {
      await onSaveLocalRun(clean);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Could not save score to database.');
    } finally {
      setSavingCallsign(false);
    }
  };

  const handlePublishClick = async () => {
    try {
      setPublishError(null);
      const clean = sanitizeCallsign(callsign);
      setCallsign(clean);
      saveCallsign(clean);
      await onPublishAfterSignIn(clean);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Could not publish score.');
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const showSignInPostButton =
    activeResult.victory && !activeResult.savedToCloud && !isSavedLocally;

  return (
    <div
      className={`fixed inset-0 z-30 flex items-start justify-center p-2 sm:p-4 overflow-y-auto transition-[opacity,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible ? 'bg-[#181411]/88 opacity-100' : 'bg-[#181411]/0 opacity-0 pointer-events-none'
      }`}
    >
      <div
        className={`w-full max-w-2xl bg-[#211c18] border border-[#f4efe4]/18 rounded-xl shadow-2xl overflow-hidden my-auto transition-[transform,opacity,max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-[0.96] translate-y-2'
        }`}
      >
        <div className="px-4 py-3 sm:px-6 sm:py-5 border-b border-[#f4efe4]/12">
          <div className="flex items-start justify-between gap-4">
            <div key={`${activeResult.stageId}-${activeResult.victory}`} className="animate-sign-in">
              <div className="text-[11px] sm:text-xs font-medium text-[#e5a93c]">
                Stage 0{activeResult.stageId} · {activeResult.stageName}
              </div>
              <h2
                className={`font-display text-2xl sm:text-3xl font-bold mt-0.5 tracking-tight ${
                  activeResult.victory ? 'text-[#f4efe4]' : 'text-[#e06a56]'
                }`}
              >
                {activeResult.victory ? 'Torii Defended' : 'GAME OVER'}
              </h2>
              <p className="text-xs text-[#cfc5b2] mt-0.5">{activeResult.reason}</p>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[11px] sm:text-xs text-[#b8ae9c]">Mastery Rank</div>
              {activeResult.victory ? (
                <>
                  <div
                    className={`font-display text-xl sm:text-2xl font-bold ${getRankColorClass(activeResult.rank)}`}
                  >
                    {activeResult.rank}
                  </div>
                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      activeResult.isNewBest
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden min-h-0">
                      <div className="text-[11px] font-medium text-[#f4c95d] mt-0.5">
                        New Global Record
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="font-display text-xl sm:text-2xl font-bold text-[#e06a56]">
                  Fallen
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Score & Playstyle Breakdown */}
        <SmoothHeight className="bg-[#1b1714]">
          <div className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 bg-[#1b1714]">
            <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
              <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10">
                <div className="text-[11px] sm:text-xs text-[#e5a93c]">Ghost</div>
                <div className="font-mono-nums text-base sm:text-lg font-bold text-[#f4efe4] mt-0.5">
                  {activeResult.score.ghostPoints}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#9e9483]">
                  {activeResult.score.unfolds} ukemy · {activeResult.score.shurikenPins} pins
                </div>
              </div>

              <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10">
                <div className="text-[11px] sm:text-xs text-[#a5b4fc]">Shadow</div>
                <div className="font-mono-nums text-base sm:text-lg font-bold text-[#f4efe4] mt-0.5">
                  {activeResult.score.shadowPoints}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#9e9483]">Flank & smoke cuts</div>
              </div>

              <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10">
                <div className="text-[11px] sm:text-xs text-[#e06a56]">Blade</div>
                <div className="font-mono-nums text-base sm:text-lg font-bold text-[#f4efe4] mt-0.5">
                  {activeResult.score.bladePoints}
                </div>
                <div className="text-[10px] sm:text-[11px] text-[#9e9483]">
                  {activeResult.score.cuts} total cuts
                </div>
              </div>
            </div>

            {activeResult.bonuses.length > 0 && (
              <div className="space-y-1 border-t border-[#f4efe4]/10 pt-2.5 animate-sign-in">
                {activeResult.bonuses.map((b, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="text-[#dfd5c3]">{b.label}</span>
                    <span className="font-mono-nums font-semibold text-[#e5a93c]">
                      +{b.points}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#f4efe4]/12 pt-3">
              <div className="text-xs text-[#b8ae9c] font-mono-nums">
                Time {formatTime(activeResult.elapsedSeconds)} · Max Combo{' '}
                {activeResult.score.maxCombo}×
              </div>
              <div className="text-right">
                <span className="text-xs text-[#b8ae9c] mr-2">Total Score</span>
                <span className="font-mono-nums text-xl sm:text-2xl font-bold text-[#f4efe4]">
                  {activeResult.score.total.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Callsign (hidden smoothly when signed in, saved on SAVE click when signed out) + Status/Post Row */}
            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                !currentUserId || activeResult.savedToCloud || isSavedLocally || showSignInPostButton
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden min-h-0">
                <div
                  className={`flex flex-wrap items-center gap-2.5 border-t border-[#f4efe4]/10 pt-3 transition-all duration-300 ${
                    currentUserId ? 'justify-end' : 'justify-between'
                  }`}
                >
                  <div
                    aria-hidden={Boolean(currentUserId)}
                    className={`grid transition-[grid-template-columns,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] flex-1 ${
                      !currentUserId
                        ? 'grid-cols-[1fr] opacity-100 min-w-[230px]'
                        : 'grid-cols-[0fr] opacity-0 min-w-0 pointer-events-none'
                    }`}
                  >
                    <div className="overflow-hidden min-w-0">
                      <div className="flex items-center gap-2">
                        <label
                          htmlFor="shinobi-callsign"
                          className="text-xs text-[#b8ae9c] whitespace-nowrap"
                        >
                          Callsign
                        </label>
                        <input
                          id="shinobi-callsign"
                          type="text"
                          maxLength={24}
                          value={callsign}
                          disabled={isSavedLocally || savingCallsign || Boolean(currentUserId)}
                          onChange={(e) => handleCallsignChange(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveCallsign();
                            }
                          }}
                          placeholder="Folded Shinobi"
                          className="flex-1 min-w-[115px] max-w-[180px] px-2.5 py-1.5 rounded-lg bg-[#241f1b] border border-[#f4efe4]/20 text-xs text-[#f4efe4] focus:outline-none focus:border-[#e5a93c] disabled:opacity-70 disabled:cursor-not-allowed transition-colors"
                        />
                        <div key={isSavedLocally ? 'saved' : 'save'} className="animate-sign-in shrink-0">
                          {isSavedLocally ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#e5a93c]/40 bg-[#e5a93c]/15 text-xs font-semibold text-[#f4c95d] whitespace-nowrap">
                              <Check className="w-3.5 h-3.5" />
                              Saved
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={savingCallsign}
                              onClick={() => void handleSaveCallsign()}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#f4efe4]/25 bg-[#2a231e] hover:bg-[#352c26] text-xs font-semibold text-[#f4efe4] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                            >
                              {savingCallsign ? 'Saving…' : 'SAVE'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cloud Post / Local Save Badge / Sign-in Button with smooth disappearance */}
                  <div
                    className={`grid transition-[grid-template-columns,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] shrink-0 ${
                      activeResult.savedToCloud ||
                      (!activeResult.victory && isSavedLocally) ||
                      showSignInPostButton
                        ? 'grid-cols-[1fr] opacity-100'
                        : 'grid-cols-[0fr] opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="overflow-hidden min-w-0">
                      {activeResult.savedToCloud ? (
                        <span
                          key="posted-sign"
                          className="animate-sign-in inline-flex items-center gap-1.5 text-xs text-[#e5a93c] font-medium whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Posted to Global Scoreboard
                        </span>
                      ) : !activeResult.victory && isSavedLocally ? (
                        <span
                          key="saved-local-sign"
                          className="animate-sign-in inline-flex items-center gap-1.5 text-xs text-[#b8ae9c] font-medium whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5 text-[#e5a93c]" />
                          Saved Locally (My Runs Only)
                        </span>
                      ) : showSignInPostButton ? (
                        <button
                          key="post-btn"
                          type="button"
                          disabled={postingToCloud}
                          onClick={handlePublishClick}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#e5a93c]/50 bg-[#e5a93c]/15 hover:bg-[#e5a93c]/25 text-xs font-semibold text-[#f4c95d] transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          {postingToCloud
                            ? 'Posting…'
                            : currentUserId
                              ? 'Post Score to Cloud'
                              : 'Sign in with Google to Post'}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                publishError
                  ? 'grid-rows-[1fr] opacity-100'
                  : 'grid-rows-[0fr] opacity-0 pointer-events-none'
              }`}
            >
              <div className="overflow-hidden min-h-0">
                {publishError && (
                  <div className="text-xs text-[#e06a56] animate-sign-in">{publishError}</div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onReturnTitle}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#f4efe4]/20 text-xs font-medium text-[#dfd5c3] hover:bg-[#f4efe4]/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Home className="w-3.5 h-3.5" />
                Stages
              </button>

              <button
                type="button"
                onClick={() => onOpenScoreboard(activeResult.entryId ?? activeResult.localRunId)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#e5a93c]/40 bg-[#e5a93c]/10 text-xs font-medium text-[#f4c95d] hover:bg-[#e5a93c]/20 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trophy className="w-3.5 h-3.5" />
                Scoreboard
              </button>

              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#f4efe4]/25 bg-[#2a231e] hover:bg-[#352c26] text-xs font-semibold text-[#f4efe4] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry Stage
              </button>

              {activeResult.victory && hasNextStage && (
                <button
                  type="button"
                  onClick={onNextStage}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#c9402b] hover:bg-[#d84c36] text-xs font-semibold text-[#f4efe4] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Next Stage
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </SmoothHeight>
      </div>
    </div>
  );
};

interface PauseHelpModalProps {
  open: boolean;
  mode: 'pause' | 'help' | null;
  stageName: string;
  mouseSensitivity: number;
  onChangeMouseSensitivity: (value: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseHelpModal: React.FC<PauseHelpModalProps> = ({
  open,
  mode,
  stageName,
  mouseSensitivity,
  onChangeMouseSensitivity,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  const { shouldRender, isVisible } = usePresence(open && Boolean(mode), 280);
  const lastModeRef = useRef<'pause' | 'help' | null>(mode);
  if (mode) {
    lastModeRef.current = mode;
  }
  const activeMode = mode ?? lastModeRef.current;

  if (!shouldRender || !activeMode) return null;

  return (
    <div
      className={`fixed inset-0 z-30 flex items-start justify-center p-2 sm:p-4 overflow-y-auto transition-[opacity,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible ? 'bg-[#181411]/88 opacity-100' : 'bg-[#181411]/0 opacity-0 pointer-events-none'
      }`}
    >
      <div
        className={`w-full max-w-2xl bg-[#211c18] border border-[#f4efe4]/18 rounded-xl shadow-2xl overflow-hidden my-auto transition-[transform,opacity,max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-[0.96] translate-y-2'
        }`}
      >
        {/* Header (matches end-of-stage modal) */}
        <div className="px-4 py-3 sm:px-6 sm:py-5 border-b border-[#f4efe4]/12">
          <div className="flex items-start justify-between gap-4">
            <div key={activeMode} className="animate-sign-in">
              <div className="text-[11px] sm:text-xs font-medium text-[#e5a93c]">
                {stageName}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold mt-0.5 tracking-tight text-[#f4efe4]">
                {activeMode === 'pause' ? 'Paused' : 'Controls & Rules'}
              </h2>
              <p className="text-xs text-[#cfc5b2] mt-0.5">
                {activeMode === 'pause'
                  ? 'Defense halted along the folded road'
                  : 'Master movement, ukemy evasion, and shuriken aiming'}
              </p>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[11px] sm:text-xs text-[#b8ae9c]">Shortcut</div>
              <div className="font-mono-nums text-sm sm:text-base font-bold text-[#e5a93c]">
                Esc / P
              </div>
            </div>
          </div>
        </div>

        {/* Controls Body */}
        <div className="p-3.5 sm:p-5 space-y-3 sm:space-y-4 bg-[#1b1714]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3 text-xs">
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">Move / Crouch</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">WASD / Arrows · C</span>
            </div>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">3s Sprint (Full Meter · 13s Refill)</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">CapsLock + Move</span>
            </div>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">Jump / Double Somersault</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">Space / ×2</span>
            </div>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">4-Way Ukemy Roll</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">Q / Shift</span>
            </div>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">Ground-Slide Tackle</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">R / X</span>
            </div>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">Katana Combo / Run Dash Hits</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">Click / E / J</span>
            </div>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">Throw Shuriken (Crouch &amp; Roll OK)</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">F / Right Click</span>
            </div>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex items-center justify-between gap-2">
              <span className="text-[#dfd5c3]">Ink Smoke Ward · Pause</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0">G · Esc / P</span>
            </div>
          </div>

          <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-semibold text-[#f4efe4]">Mouse Camera Sensitivity</div>
              <div className="text-[11px] text-[#b8ae9c]">
                Lower for steadier reticle aim or raise for faster turns
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <input
                type="range"
                min={0.3}
                max={2.0}
                step={0.05}
                value={mouseSensitivity}
                onChange={(e) => onChangeMouseSensitivity(Number(e.target.value))}
                aria-label="Mouse camera sensitivity"
                className="w-28 sm:w-32 accent-[#e5a93c] cursor-pointer"
              />
              <span className="font-mono-nums text-[#e5a93c] w-10 text-right">
                {mouseSensitivity.toFixed(2)}×
              </span>
            </div>
          </div>

          <div className="border-t border-[#f4efe4]/10 pt-2.5 space-y-2 text-xs leading-relaxed">
            <p className="text-[#dfd5c3]">
              Drag the screen (or click to lock mouse) to aim and rotate camera. Aim shurikens with
              the center reticle (press Escape or P to pause).
            </p>
            <div className="p-2.5 sm:p-3 rounded-lg bg-[#241f1b]/80 border border-[#f4efe4]/10 space-y-1 text-[11px] sm:text-xs text-[#cfc5b2]">
              <div className="font-semibold text-[#e5a93c]">Shinobi Defense Tips</div>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>
                  Hold <span className="text-[#f4efe4]">CapsLock + Move</span> with a full run meter to sprint
                  for 3s (13s full refill): sprinting slashes &amp; shurikens keep moving, while walking hits stop to strike.
                </li>
                <li>
                  Pin flying Cranes &amp; Bats with Shurikens (<span className="text-[#f4efe4]">F / R-Click</span> — even while
                  crouching or rolling) or press Ukemy (<span className="text-[#f4efe4]">Q / Shift</span>) on staggered foes.
                </li>
                <li>
                  Drop Ink Smoke (<span className="text-[#f4efe4]">G</span>) or Slide Tackle (<span className="text-[#f4efe4]">R / X</span>)
                  to slow waves; midair attacks (<span className="text-[#f4efe4]">Space / ×2</span>) preserve jump momentum.
                </li>
              </ul>
            </div>
          </div>

          {/* Footer Action Buttons (matches end-of-stage modal buttons style) */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onReturnTitle}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#f4efe4]/20 text-xs font-medium text-[#dfd5c3] hover:bg-[#f4efe4]/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5" />
              Stages
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#f4efe4]/25 bg-[#2a231e] hover:bg-[#352c26] text-xs font-semibold text-[#f4efe4] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart
            </button>
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#c9402b] hover:bg-[#d84c36] text-xs font-semibold text-[#f4efe4] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Resume
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

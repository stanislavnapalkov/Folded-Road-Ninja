import React, { useRef } from 'react';
import { Pause, Volume2, VolumeX } from 'lucide-react';
import { FloatingCallout, HudSnapshot, PlayStyle } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  callouts: FloatingCallout[];
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  touchEnabled: boolean;
  onTriggerShuriken: () => void;
  onTriggerTackle: () => void;
  onTriggerSmoke: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  callouts,
  muted,
  onToggleMute,
  onPause,
  touchEnabled,
  onTriggerShuriken,
  onTriggerTackle,
  onTriggerSmoke,
}) => {
  const lastWaveBannerRef = useRef<string | null>(hud.waveBanner);
  if (hud.waveBanner) {
    lastWaveBannerRef.current = hud.waveBanner;
  }

  const lastBossRef = useRef<{ name: string; hp: number; maxHp: number } | null>(null);
  if (hud.bossHp !== null && hud.bossMaxHp !== null) {
    lastBossRef.current = {
      name: hud.bossName ?? 'Oni',
      hp: hud.bossHp,
      maxHp: hud.bossMaxHp,
    };
  }

  const isEnding = hud.endingState !== null;
  const showWaveBanner = Boolean(hud.waveBanner && !isEnding);
  const showStageGoal = !isEnding && hud.elapsedSeconds < 4.5;
  const showTutorialHint = !isEnding && hud.elapsedSeconds < 54;
  const bossSnapshot = lastBossRef.current;
  const showBossBar = hud.bossHp !== null && hud.bossMaxHp !== null && !isEnding;

  const offscreenThreats = hud.threats.filter((t) => Math.abs(t.angle) > 0.52);

  let hintStepLabel = 'Move & Attack';
  let hintText = touchEnabled
    ? 'Left stick move · Tap SLASH or THROW to attack'
    : 'WASD / Arrows move · Click/E/J slash · F/R-Click throw (walk hits stop)';

  if (hud.elapsedSeconds >= 38) {
    hintStepLabel = 'Jump, Tackle & Smoke';
    hintText = touchEnabled
      ? 'Double-tap JUMP to flip · TACKLE & SMOKE control lanes'
      : 'Space ×2 Flip (air hits keep flying) · R/X Tackle · G Smoke · Esc/P Pause';
  } else if (hud.elapsedSeconds >= 24) {
    hintStepLabel = 'Ukemy, Crouch & Aim';
    hintText = touchEnabled
      ? 'Stagger with THROW · UKEMY rolls or unfolds up close'
      : 'Q/Shift Ukemy & C Crouch both throw Shurikens (F) · Drag/Lock to aim';
  } else if (hud.elapsedSeconds >= 12) {
    hintStepLabel = 'Sprint & Dash Hits';
    hintText = touchEnabled
      ? 'Drag screen to aim · Stop foes before the Torii behind you'
      : 'Hold CapsLock + Move (full meter) for 3s Sprint (13s refill) · Hits keep running';
  }

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const compactWaveText = `Wave ${hud.waveIndex + 1} · ${hud.waveTitle}`;

  return (
    <div
      className={`fixed inset-0 z-10 pointer-events-none flex flex-col justify-between pt-[max(0.45rem,env(safe-area-inset-top))] pb-[max(0.45rem,env(safe-area-inset-bottom))] ${
        touchEnabled
          ? 'pl-[max(3.75rem,env(safe-area-inset-left))] pr-[max(3.75rem,env(safe-area-inset-right))]'
          : 'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:pt-[max(1rem,env(safe-area-inset-top))] md:pb-[max(1rem,env(safe-area-inset-bottom))] md:pl-[max(1.25rem,env(safe-area-inset-left))] md:pr-[max(1.25rem,env(safe-area-inset-right))]'
      }`}
    >
      {/* Top HUD Section */}
      <div className="flex flex-col gap-1 sm:gap-1.5">
        <div className="flex items-start justify-between gap-2 sm:gap-4">
          {/* Top-Left: Essential Stage, Torii & Ninja HP */}
          <div className="pointer-events-auto bg-[#1b1714]/88 border border-[#f4efe4]/15 rounded-lg sm:rounded-xl px-2.5 py-1.5 sm:px-3.5 sm:py-2 shadow-lg max-w-[56vw] sm:max-w-sm">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-xs text-[#dfd5c3]">
              <span className="font-semibold text-[#e5a93c] shrink-0">0{hud.stageId}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-[#f4efe4] truncate max-w-[96px] sm:max-w-none">
                {hud.stageName}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-nums whitespace-nowrap shrink-0">
                W{hud.waveIndex + 1}/{hud.totalWaves}
              </span>
            </div>

            <div className="mt-1 sm:mt-1.5 flex flex-wrap items-center gap-x-2.5 sm:gap-x-4 gap-y-1 text-[10px] sm:text-xs">
              {/* Shrine Integrity Talismans */}
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span className="text-[#b8ae9c]">Torii</span>
                <div
                  className="flex items-center gap-0.5 sm:gap-1"
                  aria-label={`Shrine HP ${hud.shrineHp} of ${hud.shrineMaxHp}`}
                >
                  {Array.from({ length: hud.shrineMaxHp }).map((_, i) => (
                    <span
                      key={i}
                      className={`inline-block w-1.5 h-2.5 sm:w-2.5 sm:h-3.5 rounded-[2px] border transition-colors duration-200 ${
                        i < hud.shrineHp
                          ? 'bg-[#e5a93c] border-[#f7eed8]'
                          : 'bg-[#2c2520] border-[#f4efe4]/15'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Ninja HP */}
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span className="text-[#b8ae9c]">HP</span>
                <div
                  className="flex items-center gap-0.5 sm:gap-1"
                  aria-label={`Ninja HP ${hud.playerHp} of ${hud.playerMaxHp}`}
                >
                  {Array.from({ length: hud.playerMaxHp }).map((_, i) => (
                    <span
                      key={i}
                      className={`inline-block w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-sm border transition-colors duration-200 ${
                        i < hud.playerHp
                          ? 'bg-[#c9402b] border-[#f4efe4]/60'
                          : 'bg-[#2c2520] border-[#f4efe4]/15'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <span className="font-mono-nums text-[#cfc5b2] whitespace-nowrap">
                {hud.enemiesRemaining} left
              </span>
            </div>
          </div>

          {/* Center Boss Bar when Oni is active (Desktop / Tablet) */}
          {bossSnapshot && (
            <div
              className={`hidden md:block bg-[#1b1714]/90 border border-[#c9402b]/50 rounded-xl px-4 py-2 min-w-[240px] shadow-lg transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                showBossBar
                  ? 'opacity-100 translate-y-0 scale-100'
                  : 'opacity-0 -translate-y-2 scale-95 pointer-events-none'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-display text-sm font-bold text-[#f4efe4]">
                  {bossSnapshot.name}
                </span>
                <span className="font-mono-nums text-[#e5a93c]">
                  {bossSnapshot.hp}/{bossSnapshot.maxHp}
                </span>
              </div>
              <div className="h-2 w-full bg-[#2c2520] rounded-sm overflow-hidden">
                <div
                  className="h-full bg-[#c9402b] transition-all duration-150"
                  style={{ width: `${Math.max(0, (bossSnapshot.hp / bossSnapshot.maxHp) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Top-Right: Compact Score + Mute & Pause */}
          <div className="flex flex-col items-end gap-1 sm:gap-1.5 shrink-0">
            <div className="pointer-events-auto bg-[#1b1714]/88 border border-[#f4efe4]/15 rounded-lg sm:rounded-xl px-2.5 py-1 sm:px-3.5 sm:py-1.5 text-right shadow-lg">
              <div className="flex items-baseline justify-end gap-1.5 sm:gap-2">
                <span className="text-[10px] sm:text-xs text-[#b8ae9c]">Score</span>
                <span className="font-mono-nums text-xs sm:text-lg font-bold text-[#f4efe4]">
                  {hud.score.total.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-end gap-1.5 text-[10px] sm:text-[11px] font-mono-nums text-[#cfc5b2]">
                <span
                  className={`inline-block text-[#f4c95d] font-semibold transition-all duration-200 ${
                    hud.score.combo > 1
                      ? 'opacity-100 scale-100 max-w-[44px]'
                      : 'opacity-0 scale-90 max-w-0 overflow-hidden'
                  }`}
                >
                  {hud.score.combo > 1 ? `${hud.score.combo}×` : ''}
                </span>
                <span className="text-[#9e9483]">{formatTime(hud.elapsedSeconds)}</span>
              </div>
            </div>

            <div
              className={`flex items-center gap-1 sm:gap-1.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                !isEnding
                  ? 'pointer-events-auto opacity-100 scale-100'
                  : 'pointer-events-none opacity-0 scale-95'
              }`}
            >
              <button
                type="button"
                onClick={onToggleMute}
                tabIndex={isEnding ? -1 : 0}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-[#1b1714]/88 border border-[#f4efe4]/15 text-[#f4efe4] hover:bg-[#2a241f] transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onPause}
                tabIndex={isEnding ? -1 : 0}
                aria-label="Pause game (Escape or P)"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-[#2a231e] border border-[#e5a93c]/55 hover:border-[#e5a93c] hover:bg-[#362d26] text-xs font-semibold text-[#f4efe4] shadow-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5 text-[#e5a93c]" />
                <span>Pause</span>
                {!touchEnabled && (
                  <span className="hidden sm:inline text-[10px] font-mono-nums text-[#e5a93c]">
                    [Esc/P]
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Boss Bar when Oni is active */}
        {bossSnapshot && (
          <div
            className={`md:hidden w-full max-w-[220px] mx-auto bg-[#1b1714]/85 border border-[#c9402b]/50 rounded-lg px-2.5 py-0.5 shadow-lg transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              showBossBar
                ? 'opacity-100 translate-y-0 scale-100'
                : 'opacity-0 -translate-y-2 scale-95 pointer-events-none'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] mb-0.5">
              <span className="font-semibold text-[#f4efe4] truncate">{bossSnapshot.name}</span>
              <span className="font-mono-nums text-[#e5a93c] shrink-0 ml-2">
                {bossSnapshot.hp}/{bossSnapshot.maxHp}
              </span>
            </div>
            <div className="h-1 w-full bg-[#2c2520] rounded-sm overflow-hidden">
              <div
                className="h-full bg-[#c9402b] transition-all duration-150"
                style={{ width: `${Math.max(0, (bossSnapshot.hp / bossSnapshot.maxHp) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Compact Wave Banner & Quick Hint at Top-Center (leaves center enemy road clear) */}
        <div
          aria-live="polite"
          className="flex flex-col items-center gap-1 pointer-events-none"
        >
          {(showWaveBanner || showStageGoal) && lastWaveBannerRef.current && (
            <div
              className={`bg-[#1b1714]/82 border border-[#e5a93c]/40 rounded-lg text-center shadow-md transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                touchEnabled
                  ? 'px-2.5 py-0.5 max-w-[68vw]'
                  : 'px-4 py-1 max-w-[82vw] sm:max-w-xl'
              }`}
            >
              <div
                key={lastWaveBannerRef.current}
                className={
                  touchEnabled
                    ? 'text-[11px] font-semibold text-[#f4efe4] truncate'
                    : 'animate-sign-in font-display text-sm md:text-base font-bold text-[#f4efe4]'
                }
              >
                {touchEnabled ? compactWaveText : lastWaveBannerRef.current}
              </div>
              {showStageGoal && (
                <div className="text-[10px] sm:text-xs text-[#dfd5c3] truncate">
                  <span className="text-[#e5a93c] font-semibold">Goal:</span> {hud.stageGoal}
                </div>
              )}
            </div>
          )}

          {/* On Touch / Mobile viewports, place the quick first-minute tutorial hint cleanly near top-center */}
          {touchEnabled && (
            <div
              className={`bg-[#1b1714]/82 border border-[#f4efe4]/15 rounded-lg px-2.5 py-0.5 text-center shadow-md max-w-[74vw] transition-all duration-300 ${
                showTutorialHint && !showWaveBanner && !showStageGoal
                  ? 'opacity-100 translate-y-0'
                  : 'opacity-0 -translate-y-1 pointer-events-none'
              }`}
            >
              <span className="text-[10px] font-semibold text-[#e5a93c] mr-1">
                {hintStepLabel}:
              </span>
              <span className="text-[10px] text-[#dfd5c3]">{hintText}</span>
            </div>
          )}
        </div>
      </div>

      {/* Center Manual-Aim Reticle + Off-Screen Directional Threat Chevrons */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 pointer-events-none flex items-center justify-center transition-opacity duration-300 ${
          isEnding ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Off-screen / Flanking Enemy Direction Chevrons */}
        {offscreenThreats.map((t) => {
          const deg = (t.angle * 180) / Math.PI;
          const opacity = Math.max(0.45, Math.min(0.95, 1.15 - t.dist / 26));
          const chevronColor = t.nearShrine
            ? 'border-b-[#ff5e47]'
            : t.isBoss
              ? 'border-b-[#e5a93c]'
              : 'border-b-[#e06a56]';
          return (
            <div
              key={t.id}
              className="absolute flex items-center justify-center"
              style={{
                transform: `rotate(${deg}deg)`,
                opacity,
              }}
            >
              <div className="-translate-y-[66px] sm:-translate-y-[84px] flex flex-col items-center">
                <span
                  className={`w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[10px] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${chevronColor}`}
                />
                {t.nearShrine && (
                  <span className="mt-0.5 w-1.5 h-1.5 rounded-full bg-[#ff5e47] ring-1 ring-[#181411]" />
                )}
              </div>
            </div>
          );
        })}

        <div
          className={`relative flex items-center justify-center transition-transform duration-100 ${
            hud.shurikenAmmo <= 0 ? 'opacity-40' : 'opacity-95'
          } ${hud.aimOnTarget ? 'w-5 h-5 sm:w-6 sm:h-6 scale-95' : 'w-6 h-6 sm:w-8 sm:h-8 scale-100'}`}
        >
          <span
            className={`absolute inset-1 rotate-45 border transition-colors ${
              hud.aimOnTarget
                ? 'border-[#e5a93c] shadow-[0_0_6px_rgba(229,169,60,0.65)]'
                : 'border-[#f4efe4]/55 shadow-[0_0_2px_rgba(24,20,17,0.9)]'
            }`}
          />
          <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-[2px] h-1.5 bg-[#f4efe4] shadow-[0_0_2px_rgba(24,20,17,0.95)]" />
          <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-[2px] h-1.5 bg-[#f4efe4] shadow-[0_0_2px_rgba(24,20,17,0.95)]" />
          <span className="absolute -left-0.5 top-1/2 -translate-y-1/2 h-[2px] w-1.5 bg-[#f4efe4] shadow-[0_0_2px_rgba(24,20,17,0.95)]" />
          <span className="absolute -right-0.5 top-1/2 -translate-y-1/2 h-[2px] w-1.5 bg-[#f4efe4] shadow-[0_0_2px_rgba(24,20,17,0.95)]" />
          <span
            className={`w-1.5 h-1.5 rounded-full ring-1 ring-[#181411] transition-colors ${
              hud.aimOnTarget ? 'bg-[#c9402b]' : 'bg-[#f4efe4]'
            }`}
          />
        </div>
      </div>

      {/* Floating 3D-Projected Score Callouts */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        {callouts.map((c) => {
          const color =
            c.style === PlayStyle.Ghost
              ? 'text-[#f4c95d]'
              : c.style === PlayStyle.Shadow
                ? 'text-[#a5b4fc]'
                : c.style === PlayStyle.Blade
                  ? 'text-[#f4efe4]'
                  : 'text-[#e06a56]';
          return (
            <div
              key={c.id}
              className={`absolute animate-float-pop text-center ${color}`}
              style={{ left: `${c.xPercent}%`, top: `${c.yPercent}%` }}
            >
              <div className="text-sm font-bold drop-shadow-[0_2px_3px_rgba(0,0,0,0.9)]">
                {c.text}
              </div>
              {c.subtext && (
                <div className="text-[10px] font-mono-nums text-[#f4efe4]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
                  {c.subtext}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom HUD Column: Run Meter + Quick First-Minute Hint + Simplified Resource Strip */}
      <div className="flex flex-col items-center gap-1.5 pointer-events-none">
        {(hud.runActive || hud.runStamina < hud.runMaxStamina - 0.02) && !isEnding && (
          <div className="w-44 sm:w-52 bg-[#1b1714]/88 border border-[#f4efe4]/15 rounded-lg px-2.5 py-1.5 shadow-lg">
            <div className="flex items-center justify-between text-[10px] sm:text-[11px] mb-1">
              <span className="font-medium text-[#f4efe4]">Run</span>
              <span
                className={`font-mono-nums ${
                  hud.runExhausted ? 'text-[#e06a56]' : 'text-[#e5a93c]'
                }`}
              >
                {hud.runActive
                  ? `${hud.runStamina.toFixed(1)}s`
                  : `Full in ${Math.max(
                      0.1,
                      ((hud.runMaxStamina - hud.runStamina) / Math.max(0.01, hud.runMaxStamina)) *
                        13,
                    ).toFixed(1)}s`}
              </span>
            </div>
            <div className="h-1.5 w-full bg-[#2c2520] rounded-sm overflow-hidden">
              <div
                className={`h-full transition-[width] duration-75 ${
                  hud.runActive ? 'bg-[#e5a93c]' : 'bg-[#c9402b]'
                }`}
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (hud.runStamina / Math.max(0.01, hud.runMaxStamina)) * 100),
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {!touchEnabled && (
          <div
            aria-live="polite"
            className={`w-full flex justify-center transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              showTutorialHint
                ? 'opacity-100 translate-y-0 scale-100'
                : 'opacity-0 translate-y-2 scale-95'
            }`}
          >
            <div className="bg-[#1b1714]/86 border border-[#e5a93c]/35 rounded-xl px-3.5 py-1 text-center shadow-lg max-w-lg">
              <span className="text-xs font-semibold text-[#e5a93c] mr-1.5">
                {hintStepLabel}:
              </span>
              <span className="text-xs text-[#dfd5c3]">{hintText}</span>
            </div>
          </div>
        )}

        {/* Minimal Desktop Cooldown & Ammo Strip (avoids overwhelming controls list) */}
        {!touchEnabled ? (
          <div
            className={`flex justify-center transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              isEnding ? 'opacity-0 translate-y-2 pointer-events-none' : 'opacity-100 translate-y-0'
            }`}
          >
            <div
              className={`${
                isEnding ? 'pointer-events-none' : 'pointer-events-auto'
              } flex items-center gap-1 bg-[#1b1714]/86 border border-[#f4efe4]/15 rounded-xl px-3 py-1 text-xs shadow-lg`}
            >
              <button
                type="button"
                onClick={onTriggerShuriken}
                tabIndex={isEnding ? -1 : 0}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[#f4efe4]/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="font-medium text-[#f4efe4]">Shurikens</span>
                <span className="font-mono-nums text-[#e5a93c]">
                  {hud.shurikenAmmo}/{hud.maxShurikenAmmo}
                </span>
              </button>

              <span className="text-[#f4efe4]/20">|</span>

              <button
                type="button"
                onClick={onTriggerTackle}
                tabIndex={isEnding ? -1 : 0}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  hud.tackleActive
                    ? 'bg-[#a5b4fc]/25 text-[#f4efe4]'
                    : 'hover:bg-[#f4efe4]/10 text-[#f4efe4]'
                }`}
              >
                <span className="font-medium">Tackle</span>
                <span className="font-mono-nums text-[#a5b4fc]">
                  {hud.tackleCooldown > 0 ? `${hud.tackleCooldown.toFixed(1)}s` : 'Ready'}
                </span>
              </button>

              <span className="text-[#f4efe4]/20">|</span>

              <button
                type="button"
                onClick={onTriggerSmoke}
                tabIndex={isEnding ? -1 : 0}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[#f4efe4]/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="font-medium text-[#f4efe4]">Smoke</span>
                <span className="font-mono-nums text-[#e5a93c]">
                  {hud.smokeActiveTimer > 0
                    ? `${hud.smokeActiveTimer.toFixed(0)}s`
                    : hud.smokeCooldown > 0
                      ? `${Math.ceil(hud.smokeCooldown)}s`
                      : 'Ready'}
                </span>
              </button>
            </div>
          </div>
        ) : (
          <div className="h-1" />
        )}
      </div>
    </div>
  );
};

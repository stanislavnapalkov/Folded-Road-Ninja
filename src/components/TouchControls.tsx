import React, { useRef, useState } from 'react';
import { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, z: number) => void;
  onJump: () => void;
  onUkemy: () => void;
  onTackle: () => void;
  onShuriken: () => void;
  onSlash: () => void;
  onSmoke: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  hud,
  onMove,
  onJump,
  onUkemy,
  onTackle,
  onShuriken,
  onSlash,
  onSmoke,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);

  const isEnding = hud.endingState !== null;

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }

    setKnobOffset({ x: dx, y: dy });
    onMove(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      className={`fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between gap-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] pl-[max(3.75rem,env(safe-area-inset-left))] pr-[max(3.75rem,env(safe-area-inset-right))] pt-1 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isEnding ? 'opacity-0 translate-y-3' : 'opacity-100 translate-y-0'
      }`}
    >
      {/* Left Virtual Thumbstick (compact on small phones, recessed next-gen console well) */}
      <div
        ref={padRef}
        className={`${
          isEnding ? 'pointer-events-none' : 'pointer-events-auto'
        } touch-none-zone select-none relative w-[74px] h-[74px] sm:w-24 sm:h-24 md:w-28 md:h-28 rounded-full bg-gradient-to-b from-[#13100e]/92 to-[#211c18]/92 border border-[#f4efe4]/20 shadow-[inset_0_4px_12px_rgba(0,0,0,0.75),0_8px_20px_rgba(0,0,0,0.45)] flex items-center justify-center shrink-0`}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (activePointerId.current !== null) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerId.current = e.pointerId;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current === e.pointerId) resetStick();
        }}
        onPointerCancel={resetStick}
      >
        <div className="pointer-events-none absolute inset-1.5 sm:inset-2 rounded-full border border-[#f4efe4]/8" />
        <div
          className="w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-gradient-to-b from-[#f4efe4] to-[#c7bcae] border border-[#181411] shadow-[0_4px_12px_rgba(0,0,0,0.6),inset_0_1px_1px_rgba(255,255,255,0.85)] flex items-center justify-center transition-transform duration-75"
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
        >
          <div className="w-3.5 h-3.5 sm:w-5 sm:h-5 rounded-full border border-[#181411]/20 bg-[#e6dfd2]/50" />
        </div>
      </div>

      {/* Right Next-Gen Console 3x2 Action Cluster (strictly fixed >=44px sizes, zero tap resize) */}
      <div className="pointer-events-auto touch-none-zone select-none grid grid-cols-3 gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-xl sm:rounded-2xl bg-[#120f0d]/72 border border-[#f4efe4]/10 shadow-[0_10px_28px_rgba(0,0,0,0.5)] backdrop-blur-sm shrink-0">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onUkemy();
          }}
          className={`touch-manipulation select-none w-[62px] h-[44px] sm:w-[80px] sm:h-[52px] shrink-0 overflow-hidden rounded-lg sm:rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-[box-shadow,border-color,background-color,filter] duration-75 cursor-pointer active:brightness-125 active:shadow-[inset_0_3px_8px_rgba(0,0,0,0.8)] ${
            hud.ukemiActive
              ? 'bg-gradient-to-b from-[#e5a93c]/35 to-[#9b5b1a]/45 border-[#e5a93c] text-[#f4efe4] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_0_14px_rgba(229,169,60,0.35)]'
              : 'bg-gradient-to-b from-[#2b2520] to-[#171310] border-[#e5a93c]/40 text-[#f4c95d] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_4px_10px_rgba(0,0,0,0.45)]'
          }`}
        >
          <span className="w-4 sm:w-5 h-[2px] rounded-full bg-[#e5a93c]/85" />
          <span className="text-[10px] sm:text-xs font-bold leading-none tracking-wide">UKEMY</span>
          <span className="text-[8px] sm:text-[10px] font-mono-nums text-[#dfd5c3]/80 leading-none">
            {hud.ukemiActive ? 'ACTIVE' : 'ROLL'}
          </span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onShuriken();
          }}
          className="touch-manipulation select-none w-[62px] h-[44px] sm:w-[80px] sm:h-[52px] shrink-0 overflow-hidden rounded-lg sm:rounded-xl border bg-gradient-to-b from-[#2c2622] to-[#171310] border-[#f4efe4]/28 text-[#f4efe4] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_4px_10px_rgba(0,0,0,0.45)] flex flex-col items-center justify-center gap-0.5 transition-[box-shadow,border-color,background-color,filter] duration-75 cursor-pointer active:brightness-125 active:shadow-[inset_0_3px_8px_rgba(0,0,0,0.8)]"
        >
          <span className="w-4 sm:w-5 h-[2px] rounded-full bg-[#f4efe4]/80" />
          <span className="text-[10px] sm:text-xs font-bold leading-none tracking-wide">THROW</span>
          <span className="text-[8px] sm:text-[10px] font-mono-nums text-[#e5a93c] leading-none">
            ×{hud.shurikenAmmo}
          </span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onSmoke();
          }}
          className={`touch-manipulation select-none w-[62px] h-[44px] sm:w-[80px] sm:h-[52px] shrink-0 overflow-hidden rounded-lg sm:rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-[box-shadow,border-color,background-color,filter] duration-75 cursor-pointer active:brightness-125 active:shadow-[inset_0_3px_8px_rgba(0,0,0,0.8)] ${
            hud.smokeCooldown > 0
              ? 'bg-gradient-to-b from-[#211d1a] to-[#14110f] border-[#f4efe4]/15 text-[#9e9483] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_8px_rgba(0,0,0,0.4)]'
              : 'bg-gradient-to-b from-[#2b2520] to-[#171310] border-[#cfc5b2]/35 text-[#dfd5c3] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_4px_10px_rgba(0,0,0,0.45)]'
          }`}
        >
          <span
            className={`w-4 sm:w-5 h-[2px] rounded-full ${
              hud.smokeCooldown > 0 ? 'bg-[#7c7365]/60' : 'bg-[#cfc5b2]/80'
            }`}
          />
          <span className="text-[10px] sm:text-xs font-bold leading-none tracking-wide">SMOKE</span>
          <span className="text-[8px] sm:text-[10px] font-mono-nums text-[#b8ae9c] leading-none">
            {hud.smokeCooldown > 0 ? `${Math.ceil(hud.smokeCooldown)}s` : 'WARD'}
          </span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onTackle();
          }}
          className={`touch-manipulation select-none w-[62px] h-[44px] sm:w-[80px] sm:h-[52px] shrink-0 overflow-hidden rounded-lg sm:rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-[box-shadow,border-color,background-color,filter] duration-75 cursor-pointer active:brightness-125 active:shadow-[inset_0_3px_8px_rgba(0,0,0,0.8)] ${
            hud.tackleActive
              ? 'bg-gradient-to-b from-[#6366f1]/40 to-[#3730a3]/45 border-[#a5b4fc] text-[#f4efe4] shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_0_14px_rgba(165,180,252,0.35)]'
              : hud.tackleCooldown > 0
                ? 'bg-gradient-to-b from-[#211d1a] to-[#14110f] border-[#a5b4fc]/20 text-[#9e9483] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_8px_rgba(0,0,0,0.4)]'
                : 'bg-gradient-to-b from-[#2b2520] to-[#171310] border-[#a5b4fc]/40 text-[#a5b4fc] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_4px_10px_rgba(0,0,0,0.45)]'
          }`}
        >
          <span
            className={`w-4 sm:w-5 h-[2px] rounded-full ${
              hud.tackleCooldown > 0 ? 'bg-[#a5b4fc]/35' : 'bg-[#a5b4fc]/85'
            }`}
          />
          <span className="text-[10px] sm:text-xs font-bold leading-none tracking-wide">TACKLE</span>
          <span className="text-[8px] sm:text-[10px] font-mono-nums text-[#cfc5b2]/85 leading-none">
            {hud.tackleCooldown > 0 ? `${hud.tackleCooldown.toFixed(1)}s` : 'SLIDE'}
          </span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onJump();
          }}
          className="touch-manipulation select-none w-[62px] h-[44px] sm:w-[80px] sm:h-[52px] shrink-0 overflow-hidden rounded-lg sm:rounded-xl border bg-gradient-to-b from-[#2b2520] to-[#171310] border-[#f4efe4]/24 text-[#f4efe4] shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_4px_10px_rgba(0,0,0,0.45)] flex flex-col items-center justify-center gap-0.5 transition-[box-shadow,border-color,background-color,filter] duration-75 cursor-pointer active:brightness-125 active:shadow-[inset_0_3px_8px_rgba(0,0,0,0.8)]"
        >
          <span className="w-4 sm:w-5 h-[2px] rounded-full bg-[#dfd5c3]/75" />
          <span className="text-[10px] sm:text-xs font-bold leading-none tracking-wide">
            {hud.jumpCount === 1 ? 'FLIP' : 'JUMP'}
          </span>
          <span className="text-[8px] sm:text-[10px] font-mono-nums text-[#b8ae9c] leading-none">
            {hud.jumpCount === 1 ? 'AIR' : 'LEAP'}
          </span>
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onSlash();
          }}
          className="touch-manipulation select-none w-[62px] h-[44px] sm:w-[80px] sm:h-[52px] shrink-0 overflow-hidden rounded-lg sm:rounded-xl border bg-gradient-to-b from-[#dc4c35] to-[#982919] border-[#f7b2a6]/45 text-[#f4efe4] shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_14px_rgba(201,64,43,0.45)] flex flex-col items-center justify-center gap-0.5 transition-[box-shadow,border-color,background-color,filter] duration-75 cursor-pointer active:brightness-125 active:shadow-[inset_0_3px_8px_rgba(0,0,0,0.65)]"
        >
          <span className="w-4 sm:w-5 h-[2px] rounded-full bg-[#f4efe4]/90" />
          <span className="text-[10px] sm:text-xs font-bold leading-none tracking-wide">SLASH</span>
          <span className="text-[8px] sm:text-[10px] font-mono-nums text-[#f7eed8]/90 leading-none">
            {hud.slashComboStep > 0 ? `${hud.slashComboStep} / 3` : 'BLADE'}
          </span>
        </button>
      </div>
    </div>
  );
};

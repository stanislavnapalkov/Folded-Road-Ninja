import React, { useLayoutEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BookOpen,
  ChevronDown,
  Download,
  LogIn,
  LogOut,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { exportProceduralNinjaGlb } from '../character/proceduralNinjaModel';
import { DominantStyleSummary } from '../game/scoreboardService';
import { STAGES } from '../game/stages';
import { PlayStyle, SavedStageRecord } from '../game/types';
import { NinjaSkinPreview3D, PreviewModelPayload } from './NinjaSkinPreview3D';
import { SmoothHeight, usePresence } from './SmoothTransition';

interface SplashScreenProps {
  open: boolean;
  selectedStageId: number;
  onSelectStage: (stageId: number) => void;
  onStartGame: (stageId: number) => void;
  onOpenScoreboard: () => void;
  records: Record<number, SavedStageRecord>;
  user: User | null;
  dominantStyle: DominantStyleSummary;
  onSignIn: () => void;
  onSignOut: () => void;
  muted: boolean;
  onToggleMute: () => void;
  touchEnabled: boolean;
  onToggleTouch: () => void;
  modelSource: 'glb' | 'fallback';
  modelStatusText: string;
  foundBones: string[];
  onLoadGlbUrl: (url: string) => void;
  onLoadGlbFile: (file: File) => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  open,
  selectedStageId,
  onSelectStage,
  onStartGame,
  onOpenScoreboard,
  records,
  user,
  dominantStyle,
  onSignIn,
  onSignOut,
  muted,
  onToggleMute,
  touchEnabled,
  onToggleTouch,
  modelSource,
  modelStatusText,
  foundBones,
  onLoadGlbUrl,
  onLoadGlbFile,
}) => {
  const { shouldRender, isVisible } = usePresence(open, 280);
  const activeStage = STAGES.find((s) => s.id === selectedStageId) ?? STAGES[0];
  const [glbUrl, setGlbUrl] = useState('/folded-road-ninja.glb');
  const [showModelLoader, setShowModelLoader] = useState(false);
  const [showSkinGuide, setShowSkinGuide] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);
  const [previewModelPayload, setPreviewModelPayload] = useState<PreviewModelPayload>({
    kind: 'url',
    url: '/folded-road-ninja.glb',
    nonce: 0,
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const rigInnerRef = useRef<HTMLDivElement | null>(null);
  const [rigOpenHeight, setRigOpenHeight] = useState<number>(0);

  const handleExportGlb = async () => {
    if (exportingGlb) return;
    setExportingGlb(true);
    try {
      const buffer = await exportProceduralNinjaGlb();
      const blob = new Blob([buffer], { type: 'model/gltf-binary' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'folded-road-ninja.glb';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExportingGlb(false);
    }
  };

  useLayoutEffect(() => {
    if (!shouldRender) return;
    const el = rigInnerRef.current;
    if (!el) return;
    const measure = () => {
      const h = Math.max(el.offsetHeight, el.scrollHeight);
      if (h > 0) setRigOpenHeight(Math.ceil(h));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    return undefined;
  }, [shouldRender, foundBones, modelStatusText, showSkinGuide]);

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

  return (
    <div
      className={`fixed inset-0 z-20 flex items-start justify-center p-2 sm:p-4 md:p-6 overflow-y-auto transition-[opacity,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isVisible ? 'bg-[#181411]/88 opacity-100' : 'bg-[#181411]/0 opacity-0 pointer-events-none'
      }`}
    >
      <div
        className={`w-full max-w-6xl bg-[#211c18] border border-[#f4efe4]/15 rounded-xl shadow-2xl overflow-hidden my-auto transition-[transform,opacity,max-width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-[0.97] translate-y-2'
        }`}
      >
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 px-3.5 py-2.5 sm:px-6 sm:py-3.5 border-b border-[#f4efe4]/12">
          <div className="font-display text-lg sm:text-2xl font-bold tracking-wide text-[#f4efe4] whitespace-nowrap shrink-0">
            Folded Road Ninja
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <div key={user ? user.uid : 'guest'} className="animate-sign-in">
              {user ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  title={`Signed in as ${user.displayName || user.email} (${dominantStyle.style}: G ${dominantStyle.ghostPoints} · S ${dominantStyle.shadowPoints} · B ${dominantStyle.bladePoints}) — click to sign out`}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] sm:text-xs font-medium rounded-lg border border-[#f4efe4]/20 bg-[#1a1613] text-[#dfd5c3] hover:bg-[#f4efe4]/10 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {renderStyleIcon()}
                  <span className="whitespace-nowrap">{user.displayName || 'Shinobi'}</span>
                  <LogOut className="w-3.5 h-3.5 text-[#b8ae9c] shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 text-[11px] sm:text-xs font-medium rounded-lg border border-[#f4efe4]/20 text-[#f4efe4] hover:bg-[#f4efe4]/10 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#e5a93c]" />
                  Sign in
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onOpenScoreboard}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 text-[11px] sm:text-xs font-medium rounded-lg border border-[#e5a93c]/40 bg-[#e5a93c]/10 text-[#f4c95d] hover:bg-[#e5a93c]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              Scoreboard
            </button>

            <button
              type="button"
              onClick={onToggleTouch}
              className="inline-flex items-center justify-center h-8 px-2.5 sm:px-3 text-[11px] sm:text-xs font-medium rounded-lg border border-[#f4efe4]/20 text-[#f4efe4] hover:bg-[#f4efe4]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {touchEnabled ? 'Touch: On' : 'Touch: Auto'}
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-[#f4efe4]/20 text-[#f4efe4] hover:bg-[#f4efe4]/10 transition-colors shrink-0 cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* Main Hero Split (2-column even on mobile landscape md:768px / landscape) */}
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* Left: Concept Art & Selected Stage Brief */}
          <div className="md:col-span-7 flex flex-col justify-between p-3.5 sm:p-5 md:p-6 border-b md:border-b-0 md:border-r border-[#f4efe4]/12">
            <div>
              <div className="relative h-32 sm:h-44 md:h-56 w-full rounded-lg overflow-hidden border border-[#f4efe4]/15 bg-[#2a231e] mb-3 sm:mb-4">
                <img
                  key={activeStage.backdropImage}
                  src={activeStage.backdropImage}
                  alt={activeStage.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover animate-sign-in"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#181411] via-[#181411]/35 to-transparent" />
                <div
                  key={activeStage.id}
                  className="animate-sign-in absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-4"
                >
                  <div>
                    <p className="text-[11px] sm:text-xs font-medium text-[#e5a93c] tracking-wide">
                      {activeStage.subtitle}
                    </p>
                    <h1 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-[#f4efe4] leading-tight">
                      {activeStage.name}
                    </h1>
                  </div>
                  <div className="text-right text-[11px] sm:text-xs text-[#dfd5c3] font-mono-nums">
                    <div>{activeStage.waves.length} Waves</div>
                    <div>{activeStage.shrineMaxHp} Talismans</div>
                  </div>
                </div>
              </div>

              <SmoothHeight className="mb-3.5 sm:mb-5 min-h-[3.5rem] sm:min-h-[4rem]">
                <div key={activeStage.id} className="animate-sign-in space-y-1">
                  <div className="text-xs sm:text-sm font-semibold text-[#e5a93c]">
                    Goal: <span className="text-[#f4efe4] font-medium">{activeStage.goal}</span>
                  </div>
                  <p className="text-xs text-[#cfc5b2] leading-relaxed">
                    {activeStage.ruleSummary}
                  </p>
                </div>
              </SmoothHeight>

              {/* Stage Selector Grid */}
              <div>
                <h2 className="text-[11px] sm:text-xs font-semibold text-[#b8ae9c] tracking-wider mb-2">
                  Select Stage
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STAGES.map((st) => {
                    const selected = st.id === selectedStageId;
                    const rec = records[st.id];
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onSelectStage(st.id)}
                        className={`text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#c9402b]/20 border-[#c9402b] text-[#f4efe4]'
                            : 'bg-[#1a1613] border-[#f4efe4]/12 text-[#cfc5b2] hover:border-[#f4efe4]/35'
                        }`}
                      >
                        <div className="text-[11px] font-mono-nums text-[#e5a93c]">
                          0{st.id} · {st.timeOfDay}
                        </div>
                        <div className="font-semibold text-xs sm:text-sm truncate mt-0.5">
                          {st.name}
                        </div>
                        <div className="text-[10px] sm:text-[11px] text-[#a39988] font-mono-nums mt-0.5 truncate">
                          {rec ? `${rec.bestScore} pts · ${rec.bestRank}` : `${st.waves.length} waves`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional GLB Model Loader / Rig Status */}
              <div className="mt-3.5 pt-3 border-t border-[#f4efe4]/10">
                <button
                  type="button"
                  aria-expanded={showModelLoader}
                  onClick={() => setShowModelLoader((v) => !v)}
                  className="w-full flex items-center justify-between text-xs text-[#b8ae9c] hover:text-[#f4efe4] transition-colors cursor-pointer"
                >
                  <span className="truncate">
                    Character Rig:{' '}
                    <strong className="text-[#dfd5c3]">
                      {modelSource === 'glb' ? 'GLB Loaded' : '1.36m Chibi Rig'}
                    </strong>{' '}
                    · {foundBones.length} bones
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform duration-300 ease-out ${
                      showModelLoader ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                </button>

                <div style={rigOpenHeight > 0 ? { minHeight: `${rigOpenHeight}px` } : undefined}>
                  <div
                    aria-hidden={!showModelLoader}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      showModelLoader
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="overflow-hidden min-h-0">
                      <div ref={rigInnerRef} className="pt-2.5">
                        <div className="p-2.5 rounded-lg bg-[#1a1613] border border-[#f4efe4]/12 space-y-2 text-xs">
                          <div className="text-[#b8ae9c]">{modelStatusText}</div>
                          <div className="text-[#cfc5b2]">
                            Bones:{' '}
                            <span className="font-mono-nums text-[#e5a93c]">
                              {foundBones.length > 0 ? foundBones.join(', ') : 'none'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={glbUrl}
                              onChange={(e) => setGlbUrl(e.target.value)}
                              aria-label="Character GLB URL"
                              placeholder="/folded-road-ninja.glb"
                              className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded bg-[#241f1b] border border-[#f4efe4]/20 text-[#f4efe4] font-mono-nums text-xs focus:outline-none focus:border-[#e5a93c]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                onLoadGlbUrl(glbUrl);
                                setPreviewModelPayload((prev) => ({
                                  kind: 'url',
                                  url: glbUrl,
                                  nonce: prev.nonce + 1,
                                }));
                              }}
                              className="px-3 py-1.5 rounded bg-[#2c2520] hover:bg-[#3a312b] text-[#f4efe4] font-medium transition-colors cursor-pointer"
                            >
                              Load URL
                            </button>
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept=".glb,.gltf"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  onLoadGlbFile(file);
                                  setPreviewModelPayload((prev) => ({
                                    kind: 'file',
                                    file,
                                    nonce: prev.nonce + 1,
                                  }));
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#f4efe4]/20 text-[#dfd5c3] hover:bg-[#f4efe4]/10 transition-colors cursor-pointer"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Upload .GLB
                            </button>
                            <button
                              type="button"
                              disabled={exportingGlb}
                              onClick={() => void handleExportGlb()}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#e5a93c]/45 bg-[#e5a93c]/12 text-[#f4c95d] hover:bg-[#e5a93c]/22 transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <Download className="w-3.5 h-3.5" />
                              {exportingGlb ? 'Exporting…' : 'Export .GLB'}
                            </button>
                            <a
                              href="/ninja-skin-spec.md"
                              download="ninja-skin-spec.md"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#f4efe4]/20 text-[#dfd5c3] hover:bg-[#f4efe4]/10 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Skin Spec (.md)
                            </a>
                            <button
                              type="button"
                              aria-expanded={showSkinGuide}
                              onClick={() => setShowSkinGuide((v) => !v)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#f4efe4]/20 text-[#dfd5c3] hover:bg-[#f4efe4]/10 transition-colors cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5 text-[#e5a93c]" />
                              {showSkinGuide ? 'Hide Guide' : 'Skin Guide'}
                            </button>
                          </div>
                          {showSkinGuide && (
                            <div className="p-2.5 rounded bg-[#211c18] border border-[#e5a93c]/25 space-y-1.5 text-[11px] text-[#cfc5b2] leading-relaxed">
                              <div className="font-semibold text-[#e5a93c]">
                                New Player Skin Requirements (glTF 2.0 / .GLB)
                              </div>
                              <div>
                                • <strong className="text-[#f4efe4]">Scale &amp; Facing:</strong>{' '}
                                <span className="font-mono-nums">~1.36 m</span> tall, feet at{' '}
                                <span className="font-mono-nums">Y=0</span>, facing{' '}
                                <span className="font-mono-nums">+Z</span>, limbs along{' '}
                                <span className="font-mono-nums">-Y</span>.
                              </div>
                              <div>
                                • <strong className="text-[#f4efe4]">Required Nodes:</strong>{' '}
                                <span className="font-mono-nums text-[#dfd5c3]">
                                  NinjaRoot → Pelvis [0,0.48,0] → Katana, ThighL/ShinL,
                                  ThighR/ShinR, Chest → Head, ScarfA/B, ArmL→HandL,
                                  ArmR→HandR→Sword
                                </span>
                                . Shurikens spawn at <span className="font-mono-nums">HandR</span>;{' '}
                                <span className="font-mono-nums">Sword</span> uses scale{' '}
                                <span className="font-mono-nums">0.001</span> hidden /{' '}
                                <span className="font-mono-nums">1</span> drawn.
                              </div>
                              <div>
                                • <strong className="text-[#f4efe4]">25 Animation Clips:</strong>{' '}
                                <span className="font-mono-nums text-[#dfd5c3]">
                                  Idle, Walk, Run, CrouchIdle, CrouchWalk, Stance, Slash, Slash2,
                                  Slash3, AirSlash, RunSlash, RunSlash2, Jump, Somersault, Tackle,
                                  Throw, CrouchThrow, RunThrow, Ukemi, UkemiBack, UkemiLeft,
                                  UkemiRight, Death, DeathBack, Victory
                                </span>
                                .
                              </div>
                              <div>
                                • <strong className="text-[#f4efe4]">Palette:</strong> Cloth{' '}
                                <span className="font-mono-nums">#353230</span>, Trim{' '}
                                <span className="font-mono-nums">#22201f</span>, Skin{' '}
                                <span className="font-mono-nums">#f4dec6</span>, Blade{' '}
                                <span className="font-mono-nums">#dce2e6</span>, Guard{' '}
                                <span className="font-mono-nums">#d1a34b</span>. Export via{' '}
                                <em>Export .GLB</em>, edit meshes/materials in Blender keeping node
                                names &amp; animations, then test via <em>Upload .GLB</em>.
                              </div>
                            </div>
                          )}
                          <div className="text-[11px] text-[#9e9483]">
                            Accepts local paths (e.g. /folded-road-ninja.glb) or https:// .glb/.gltf links.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Clear Controls & Scoring Instructions */}
          <div className="md:col-span-5 p-3.5 sm:p-5 md:p-6 bg-[#1b1714] flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#f4efe4] mb-2.5 sm:mb-3">
                How to Defend the Road
              </h2>

              <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
                <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#f4efe4]/10">
                  <div>
                    <div className="font-semibold text-[#f4efe4]">Move, 3s Sprint &amp; Crouch</div>
                    <div className="text-[11px] text-[#b8ae9c]">
                      Hold CapsLock + Move when meter is full (13s refill) · C to crouch
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-nums text-[#e5a93c] text-right shrink-0">
                    WASD / Arrows · CapsLock · C
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#f4efe4]/10">
                  <div>
                    <div className="font-semibold text-[#f4efe4]">Jump &amp; Double Somersault</div>
                    <div className="text-[11px] text-[#b8ae9c]">
                      Midair slashes &amp; shurikens keep full jump momentum
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-nums text-[#e5a93c] text-right shrink-0">
                    Space / ×2
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#f4efe4]/10">
                  <div>
                    <div className="font-semibold text-[#f4efe4]">4-Way Ukemy</div>
                    <div className="text-[11px] text-[#b8ae9c]">
                      Roll Front, Back, Left, or Right · Unfold foes &amp; throw mid-roll
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-nums text-[#e5a93c] text-right shrink-0">
                    Q / Shift
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#f4efe4]/10">
                  <div>
                    <div className="font-semibold text-[#f4efe4]">Ground-Slide Tackle</div>
                    <div className="text-[11px] text-[#b8ae9c]">
                      Low ground slide that knocks back &amp; staggers foes (+35 Shadow)
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-nums text-[#e5a93c] text-right shrink-0">
                    R / X
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#f4efe4]/10">
                  <div>
                    <div className="font-semibold text-[#f4efe4]">Katana &amp; Run Dash Hits</div>
                    <div className="text-[11px] text-[#b8ae9c]">
                      Walk hits stop to strike · Sprint hits dash &amp; spin without stopping
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-nums text-[#e5a93c] text-right shrink-0">
                    Click / E / J
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#f4efe4]/10">
                  <div>
                    <div className="font-semibold text-[#f4efe4]">Throw Shuriken (Manual Aim)</div>
                    <div className="text-[11px] text-[#b8ae9c]">
                      Works standing, crouching, rolling &amp; sprinting (RunThrow keeps stride)
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-nums text-[#e5a93c] text-right shrink-0">
                    F / R-Click
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 py-1.5 border-b border-[#f4efe4]/10">
                  <div>
                    <div className="font-semibold text-[#f4efe4]">Ink Smoke Ward · Aim · Pause</div>
                    <div className="text-[11px] text-[#b8ae9c]">
                      Slows foes in smoke · Lock/drag camera to aim · Pause anytime
                    </div>
                  </div>
                  <div className="text-[11px] font-mono-nums text-[#e5a93c] text-right shrink-0">
                    G · Mouse · Esc / P
                  </div>
                </div>
              </div>

              {showSkinGuide && (
                <div className="mt-3.5 animate-sign-in">
                  <NinjaSkinPreview3D modelPayload={previewModelPayload} />
                </div>
              )}
            </div>

            {/* Playstyle Scoring Legend */}
            <div className="p-3 rounded-lg bg-[#241f1b] border border-[#f4efe4]/12 space-y-2">
              <div className="text-xs font-semibold text-[#dfd5c3]">
                Three Playstyles, One Global Scoreboard
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                <div className="p-2 rounded bg-[#1b1714] border border-[#f4efe4]/10">
                  <div className="flex items-center gap-1 font-semibold text-[#e5a93c]">
                    <Sparkles className="w-3 h-3" />
                    Ghost
                  </div>
                  <div className="text-[10px] text-[#b8ae9c] mt-0.5 leading-snug">
                    <div>Ukemy & Pins</div>
                    <div className="font-mono-nums text-[#e5a93c]">+100</div>
                  </div>
                </div>
                <div className="p-2 rounded bg-[#1b1714] border border-[#f4efe4]/10">
                  <div className="flex items-center gap-1 font-semibold text-[#a5b4fc]">
                    <Shield className="w-3 h-3" />
                    Shadow
                  </div>
                  <div className="text-[10px] text-[#b8ae9c] mt-0.5 leading-snug">
                    <div>Smoke/Stun</div>
                    <div className="font-mono-nums text-[#a5b4fc]">+75</div>
                  </div>
                </div>
                <div className="p-2 rounded bg-[#1b1714] border border-[#f4efe4]/10">
                  <div className="flex items-center gap-1 font-semibold text-[#e06a56]">
                    <Swords className="w-3 h-3" />
                    Blade
                  </div>
                  <div className="text-[10px] text-[#b8ae9c] mt-0.5 leading-snug">
                    <div>Open Combat</div>
                    <div className="font-mono-nums text-[#e06a56]">+50</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Action Bar: symmetric top/bottom indentation with Start Defense on the right */}
        <footer className="px-3.5 py-3 sm:px-6 sm:py-3.5 border-t border-[#f4efe4]/12 bg-[#1e1a16] flex items-center justify-between gap-3">
          <div className="text-[11px] sm:text-xs text-[#b8ae9c] truncate">
            Keep the Torii unbroken
          </div>
          <button
            type="button"
            onClick={() => onStartGame(selectedStageId)}
            className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#c9402b] hover:bg-[#d84c36] text-[#f4efe4] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-lg"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Defense
          </button>
        </footer>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ChevronLeft, ChevronRight, Eye, Pause, Play, Repeat, RotateCw } from 'lucide-react';
import { createProceduralNinjaBundle } from '../character/proceduralNinjaModel';
import { disposeObjectTree } from '../game/materials';

export type PreviewModelPayload =
  | { kind: 'procedural'; nonce: number }
  | { kind: 'url'; url: string; nonce: number }
  | { kind: 'file'; file: File; nonce: number };

interface NinjaSkinPreview3DProps {
  modelPayload: PreviewModelPayload;
}

const ALL_SHOWCASE_CLIPS = [
  'Idle',
  'Walk',
  'Run',
  'CrouchIdle',
  'CrouchWalk',
  'Stance',
  'Slash',
  'Slash2',
  'Slash3',
  'AirSlash',
  'RunSlash',
  'RunSlash2',
  'Throw',
  'CrouchThrow',
  'RunThrow',
  'Jump',
  'Somersault',
  'Tackle',
  'Ukemi',
  'UkemiBack',
  'UkemiLeft',
  'UkemiRight',
  'Death',
  'DeathBack',
  'Victory',
] as const;

const CONTINUOUS_CLIPS = new Set<string>([
  'Idle',
  'Walk',
  'Run',
  'CrouchIdle',
  'CrouchWalk',
  'Stance',
  'Victory',
]);

const SLASH_CLIPS = new Set<string>([
  'Slash',
  'Slash2',
  'Slash3',
  'AirSlash',
  'RunSlash',
  'RunSlash2',
]);

const THROW_CLIPS = new Set<string>(['Throw', 'CrouchThrow', 'RunThrow']);

const RIG_JOINT_NAMES = [
  'Pelvis',
  'Chest',
  'Head',
  'HandL',
  'HandR',
  'Sword',
  'Katana',
  'ShinL',
  'ShinR',
] as const;

interface PreviewSlashStripe {
  mesh: THREE.Mesh;
  startSweep: number;
  endSweep: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface PreviewSlashArc {
  root: THREE.Group;
  stripes: PreviewSlashStripe[];
  life: number;
  maxLife: number;
}

interface PreviewShuriken {
  mesh: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const _jointWorldPos = new THREE.Vector3();
const _handPos = new THREE.Vector3();

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(8, 6, 5, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 6, 5, 0.28)');
  grad.addColorStop(1, 'rgba(8, 6, 5, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getRecoveryClip(clipName: string): string {
  if (clipName === 'CrouchThrow') return 'CrouchIdle';
  if (clipName === 'Slash' || clipName === 'Slash2' || clipName === 'Slash3') return 'Stance';
  if (clipName === 'RunSlash' || clipName === 'RunSlash2' || clipName === 'RunThrow') return 'Run';
  return 'Idle';
}

function getTargetFocusY(clipName: string): number {
  if (clipName === 'CrouchIdle' || clipName === 'CrouchWalk' || clipName === 'CrouchThrow') {
    return 0.48;
  }
  if (clipName === 'Jump' || clipName === 'Somersault' || clipName === 'AirSlash') {
    return 0.78;
  }
  if (clipName === 'Death' || clipName === 'DeathBack') {
    return 0.34;
  }
  return 0.68;
}

function createShurikenPreviewMesh(): THREE.Group {
  const group = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.85,
  });
  const rimMat = new THREE.MeshBasicMaterial({
    color: 0xf6c967,
    transparent: true,
    opacity: 0.9,
  });
  const armGeo = new THREE.BoxGeometry(0.16, 0.012, 0.036);
  const armA = new THREE.Mesh(armGeo, bladeMat);
  const armB = new THREE.Mesh(armGeo, bladeMat);
  armB.rotation.y = Math.PI / 2;
  const centerRing = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.095, 16), rimMat);
  centerRing.rotation.x = -Math.PI / 2;
  group.add(armA, armB, centerRing);
  return group;
}

export const NinjaSkinPreview3D: React.FC<NinjaSkinPreview3DProps> = ({ modelPayload }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [availableClips, setAvailableClips] = useState<string[]>([...ALL_SHOWCASE_CLIPS]);
  const [activeClip, setActiveClip] = useState<string>('Slash');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [autoSwipe, setAutoSwipe] = useState<boolean>(false);
  const [showRigOverlay, setShowRigOverlay] = useState<boolean>(false);
  const [swipeOffsetPx, setSwipeOffsetPx] = useState<number>(0);

  const activeClipRef = useRef<string>(activeClip);
  activeClipRef.current = activeClip;
  const availableClipsRef = useRef<string[]>(availableClips);
  availableClipsRef.current = availableClips;
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const autoRotateRef = useRef<boolean>(autoRotate);
  autoRotateRef.current = autoRotate;
  const showRigRef = useRef<boolean>(showRigOverlay);
  showRigRef.current = showRigOverlay;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rigOverlayRef = useRef<THREE.Group | null>(null);
  const rigJointNodesRef = useRef<Array<{ node: THREE.Object3D; marker: THREE.Mesh }>>([]);
  const modelHolderRef = useRef<THREE.Group | null>(null);
  const handRNodeRef = useRef<THREE.Object3D | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);

  // Smooth loop & VFX state inside the render tick
  const loopPhaseRef = useRef<'playing' | 'holding' | 'recovering'>('playing');
  const phaseTimerRef = useRef<number>(0);
  const clipElapsedRef = useRef<number>(0);
  const vfxFiredForClipRef = useRef<boolean>(false);
  const slashArcsRef = useRef<PreviewSlashArc[]>([]);
  const shurikensRef = useRef<PreviewShuriken[]>([]);

  // Pointer swipe tracking on the swipe bar
  const swipeStartXRef = useRef<number | null>(null);
  const swipePointerIdRef = useRef<number | null>(null);

  const clearPreviewVfx = useCallback(() => {
    const scene = sceneRef.current;
    for (const arc of slashArcsRef.current) {
      scene?.remove(arc.root);
      for (const s of arc.stripes) {
        s.mesh.geometry.dispose();
        (s.mesh.material as THREE.Material).dispose();
      }
    }
    slashArcsRef.current = [];
    for (const sh of shurikensRef.current) {
      scene?.remove(sh.mesh);
      disposeObjectTree(sh.mesh);
    }
    shurikensRef.current = [];
  }, []);

  const spawnPreviewSlashArc = useCallback((clipName: string) => {
    const scene = sceneRef.current;
    if (!scene) return;

    const arcRoot = new THREE.Group();
    arcRoot.position.set(0, clipName === 'AirSlash' ? 0.78 : 0.62, 0.14);

    const swingPlane = new THREE.Group();
    const isWhirlwind = clipName === 'RunSlash2';
    const isRunSlash = clipName === 'RunSlash';
    const isVertical = clipName === 'Slash3' || clipName === 'AirSlash';

    if (isWhirlwind) {
      swingPlane.rotation.set(0, 0, -0.14);
    } else if (isRunSlash) {
      swingPlane.rotation.set(0, 0, -0.44);
    } else if (isVertical) {
      swingPlane.rotation.set(0, 0, Math.PI * 0.5);
    } else if (clipName === 'Slash2') {
      swingPlane.rotation.set(0, 0, 0.72);
    } else {
      swingPlane.rotation.set(0, 0, 0);
    }
    arcRoot.add(swingPlane);

    const outerR = isWhirlwind ? 1.05 : isRunSlash ? 0.94 : 0.84;
    const stripeSpecs = isWhirlwind
      ? [
          { inner: outerR * 0.85, outer: outerR, span: Math.PI * 1.45, lag: 0.0, color: 0xffffff, opacity: 0.95 },
          { inner: outerR * 0.62, outer: outerR * 0.82, span: Math.PI * 1.25, lag: 0.14, color: 0xffd166, opacity: 0.88 },
          { inner: outerR * 0.42, outer: outerR * 0.59, span: Math.PI * 1.05, lag: 0.28, color: 0xe63946, opacity: 0.76 },
        ]
      : isRunSlash || isVertical
        ? [
            { inner: outerR * 0.86, outer: outerR, span: Math.PI * 0.86, lag: 0.0, color: 0xffffff, opacity: 0.95 },
            { inner: outerR * 0.64, outer: outerR * 0.84, span: Math.PI * 0.74, lag: 0.12, color: 0xffd166, opacity: 0.86 },
            { inner: outerR * 0.42, outer: outerR * 0.6, span: Math.PI * 0.6, lag: 0.24, color: 0xff6b35, opacity: 0.74 },
          ]
        : [
            { inner: outerR * 0.87, outer: outerR, span: Math.PI * 0.76, lag: 0.0, color: 0xffffff, opacity: 0.95 },
            { inner: outerR * 0.65, outer: outerR * 0.84, span: Math.PI * 0.64, lag: 0.12, color: 0xdbeeff, opacity: 0.84 },
            { inner: outerR * 0.44, outer: outerR * 0.61, span: Math.PI * 0.52, lag: 0.24, color: 0xf6c967, opacity: 0.7 },
          ];

    const baseStart = isWhirlwind
      ? -Math.PI * 0.85
      : isRunSlash
        ? 1.56
        : isVertical
          ? 1.42
          : clipName === 'Slash2'
            ? -1.36
            : 1.36;
    const baseEnd = isWhirlwind
      ? Math.PI * 1.25
      : isRunSlash
        ? -1.56
        : isVertical
          ? -1.36
          : clipName === 'Slash2'
            ? 1.36
            : -1.36;
    const sweepSign = Math.sign(baseEnd - baseStart);

    const stripes: PreviewSlashStripe[] = [];
    for (const spec of stripeSpecs) {
      const geo = new THREE.RingGeometry(
        spec.inner,
        spec.outer,
        24,
        1,
        -spec.span * 0.5,
        spec.span,
      );
      geo.rotateX(-Math.PI / 2);
      geo.rotateY(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: spec.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const startSweep = baseStart - sweepSign * spec.lag * 0.72;
      const endSweep = baseEnd - sweepSign * spec.lag * 0.32;
      mesh.rotation.y = startSweep;
      swingPlane.add(mesh);
      stripes.push({
        mesh,
        startSweep,
        endSweep,
        startScale: 0.92,
        endScale: 1.14,
        baseOpacity: spec.opacity,
      });
    }

    scene.add(arcRoot);
    slashArcsRef.current.push({
      root: arcRoot,
      stripes,
      life: 0,
      maxLife: isWhirlwind ? 0.3 : 0.24,
    });
  }, []);

  const spawnPreviewShuriken = useCallback((clipName: string) => {
    const scene = sceneRef.current;
    if (!scene) return;

    const mesh = createShurikenPreviewMesh();
    if (handRNodeRef.current) {
      handRNodeRef.current.getWorldPosition(_handPos);
      mesh.position.copy(_handPos);
    } else {
      mesh.position.set(0.22, clipName === 'CrouchThrow' ? 0.42 : 0.66, 0.22);
    }
    scene.add(mesh);
    shurikensRef.current.push({
      mesh,
      vx: 0,
      vy: 0.08,
      vz: 4.8,
      life: 0,
      maxLife: 0.26,
    });
  }, []);

  const startClipSmooth = useCallback((clipName: string, fadeDuration = 0.26) => {
    const actions = actionsRef.current;
    const next = actions.get(clipName) ?? actions.get('Idle') ?? actions.values().next().value;
    if (!next) return;

    const resolvedName = next.getClip().name;
    const isContinuous = CONTINUOUS_CLIPS.has(resolvedName);

    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    if (isContinuous) {
      next.loop = THREE.LoopRepeat;
      next.clampWhenFinished = false;
    } else {
      next.loop = THREE.LoopOnce;
      next.clampWhenFinished = true;
    }

    if (currentActionRef.current && currentActionRef.current !== next) {
      currentActionRef.current.crossFadeTo(next, fadeDuration, false);
    }
    next.play();
    currentActionRef.current = next;

    loopPhaseRef.current = 'playing';
    phaseTimerRef.current = 0;
    clipElapsedRef.current = 0;
    vfxFiredForClipRef.current = false;
  }, []);

  const swipeMove = useCallback((direction: -1 | 1) => {
    const list = availableClipsRef.current;
    if (list.length === 0) return;
    const idx = list.indexOf(activeClipRef.current);
    const currentIdx = idx >= 0 ? idx : 0;
    const nextIdx = (currentIdx + direction + list.length) % list.length;
    setActiveClip(list[nextIdx]);
    setIsPlaying(true);
  }, []);

  // Switch clip smoothly without tearing down WebGL context
  useEffect(() => {
    startClipSmooth(activeClip, 0.26);
  }, [activeClip, startClipSmooth]);

  // Auto-swipe timer when Auto is enabled
  useEffect(() => {
    if (!autoSwipe || !isPlaying) return;
    const id = window.setInterval(() => {
      swipeMove(1);
    }, 2400);
    return () => window.clearInterval(id);
  }, [autoSwipe, isPlaying, swipeMove]);

  // Sync OrbitControls auto-rotate & rig overlay visibility
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = !isSoftwareGlRef.current && autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (rigOverlayRef.current) {
      rigOverlayRef.current.visible = showRigOverlay;
    }
  }, [showRigOverlay]);

  // Initialize Three.js Studio Preview Scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    isSoftwareGlRef.current = isSoftwareGl;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x16120f);
    scene.fog = new THREE.FogExp2(0x16120f, 0.085);
    sceneRef.current = scene;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
    camera.position.set(1.08, 1.04, 2.32);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.45;
    controls.maxDistance = 4.0;
    controls.minPolarAngle = 0.25;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 1.5;
    controls.target.set(0, 0.68, 0);
    controls.update();
    controlsRef.current = controls;

    // 3-Point Warm/Cool Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xbcd4f5, 0x3b2c20, 0.92);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1db, 2.1);
    keyLight.position.set(2.4, 3.8, 2.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 12;
    keyLight.shadow.camera.left = -1.5;
    keyLight.shadow.camera.right = 1.5;
    keyLight.shadow.camera.top = 1.5;
    keyLight.shadow.camera.bottom = -1.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe5a93c, 1.05);
    rimLight.position.set(-2.2, 2.0, -2.5);
    scene.add(rimLight);

    // Grounded Multi-Part Origami Pedestal (feet sit flush at y = 0)
    const plinthGroup = new THREE.Group();
    const plinthBaseMat = new THREE.MeshStandardMaterial({
      color: 0x261f1a,
      roughness: 0.85,
      metalness: 0.05,
    });
    const plinthGoldMat = new THREE.MeshStandardMaterial({
      color: 0xd1a34b,
      roughness: 0.34,
      metalness: 0.78,
    });
    const plinthCrimsonMat = new THREE.MeshStandardMaterial({
      color: 0xc9402b,
      roughness: 0.58,
      metalness: 0.08,
    });

    const plinthBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.74, 0.09, 28),
      plinthBaseMat,
    );
    plinthBase.position.y = -0.045;
    plinthBase.receiveShadow = true;

    const plinthRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.012, 10, 32),
      plinthGoldMat,
    );
    plinthRim.rotation.x = Math.PI / 2;
    plinthRim.position.y = -0.004;

    // +Z forward orientation chevron on front of pedestal
    const forwardMarker = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.09, 3),
      plinthCrimsonMat,
    );
    forwardMarker.rotation.x = Math.PI / 2;
    forwardMarker.position.set(0, 0.004, 0.6);

    const contactShadowTex = createContactShadowTexture();
    const contactShadowMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const contactShadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.1),
      contactShadowMat,
    );
    contactShadowPlane.rotation.x = -Math.PI / 2;
    contactShadowPlane.position.y = 0.002;

    plinthGroup.add(plinthBase, plinthRim, forwardMarker, contactShadowPlane);
    scene.add(plinthGroup);

    const modelHolder = new THREE.Group();
    scene.add(modelHolder);
    modelHolderRef.current = modelHolder;

    // Rig inspection overlay (+X/+Y/+Z axes + joint markers)
    const rigOverlay = new THREE.Group();
    rigOverlay.visible = showRigRef.current;
    const axesHelper = new THREE.AxesHelper(0.42);
    axesHelper.position.y = 0.006;
    rigOverlay.add(axesHelper);
    scene.add(rigOverlay);
    rigOverlayRef.current = rigOverlay;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let disposed = false;
    let frameId = 0;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const activeName = activeClipRef.current;

      if (mixerRef.current && isPlayingRef.current) {
        mixerRef.current.update(dt);

        // Smooth one-shot loop cycle: play -> brief hold -> smooth recovery -> next replay
        if (!CONTINUOUS_CLIPS.has(activeName)) {
          if (loopPhaseRef.current === 'playing') {
            clipElapsedRef.current += dt;

            // Fire 3D katana swipe arc or shuriken flick at the exact strike frame
            if (!vfxFiredForClipRef.current && clipElapsedRef.current >= 0.09) {
              if (SLASH_CLIPS.has(activeName)) {
                vfxFiredForClipRef.current = true;
                spawnPreviewSlashArc(activeName);
              } else if (THROW_CLIPS.has(activeName) && clipElapsedRef.current >= 0.13) {
                vfxFiredForClipRef.current = true;
                spawnPreviewShuriken(activeName);
              }
            }
          } else if (loopPhaseRef.current === 'holding') {
            phaseTimerRef.current -= dt;
            if (phaseTimerRef.current <= 0) {
              const recoveryName = getRecoveryClip(activeName);
              const recoveryAction = actionsRef.current.get(recoveryName);
              if (recoveryAction && currentActionRef.current) {
                recoveryAction.reset();
                recoveryAction.loop = THREE.LoopRepeat;
                recoveryAction.setEffectiveTimeScale(1);
                recoveryAction.setEffectiveWeight(1);
                currentActionRef.current.crossFadeTo(recoveryAction, 0.24, false);
                recoveryAction.play();
                currentActionRef.current = recoveryAction;
                loopPhaseRef.current = 'recovering';
                phaseTimerRef.current = 0.28;
              } else {
                startClipSmooth(activeName, 0.24);
              }
            }
          } else if (loopPhaseRef.current === 'recovering') {
            phaseTimerRef.current -= dt;
            if (phaseTimerRef.current <= 0) {
              startClipSmooth(activeName, 0.22);
            }
          }
        }
      }

      // Smooth kinetic motion on modelHolder (360° Somersault spin + gentle Jump lift + damped reset)
      let desiredHolderY = 0;
      let desiredHolderZ = 0;
      let desiredRotX = 0;
      if (loopPhaseRef.current === 'playing') {
        if (activeName === 'Somersault') {
          const p = THREE.MathUtils.clamp(clipElapsedRef.current / 0.46, 0, 1);
          desiredRotX = p * Math.PI * 2;
          desiredHolderY = Math.sin(p * Math.PI) * 0.28;
        } else if (activeName === 'Jump' || activeName === 'AirSlash') {
          const dur = activeName === 'Jump' ? 0.68 : 0.36;
          const p = THREE.MathUtils.clamp(clipElapsedRef.current / dur, 0, 1);
          desiredHolderY = Math.sin(p * Math.PI) * 0.22;
        } else if (activeName === 'RunSlash' || activeName === 'Tackle') {
          const p = THREE.MathUtils.clamp(clipElapsedRef.current / 0.34, 0, 1);
          desiredHolderZ = Math.sin(p * Math.PI) * 0.12;
        }
      }

      if (activeName === 'Somersault' && loopPhaseRef.current === 'playing') {
        modelHolder.rotation.x = desiredRotX;
      } else {
        modelHolder.rotation.x = THREE.MathUtils.damp(modelHolder.rotation.x, 0, 12, dt);
      }
      modelHolder.position.y = THREE.MathUtils.damp(modelHolder.position.y, desiredHolderY, 10, dt);
      modelHolder.position.z = THREE.MathUtils.damp(modelHolder.position.z, desiredHolderZ, 10, dt);

      // Smooth camera target elevation matching crouch/jump/death
      controls.target.y = THREE.MathUtils.damp(
        controls.target.y,
        getTargetFocusY(activeName),
        6,
        dt,
      );

      // Update 3D katana swipe arcs
      for (let i = slashArcsRef.current.length - 1; i >= 0; i--) {
        const arc = slashArcsRef.current[i];
        arc.life += dt;
        if (arc.life >= arc.maxLife) {
          scene.remove(arc.root);
          for (const s of arc.stripes) {
            s.mesh.geometry.dispose();
            (s.mesh.material as THREE.Material).dispose();
          }
          slashArcsRef.current.splice(i, 1);
          continue;
        }
        const t = arc.life / arc.maxLife;
        const easeOut = 1 - Math.pow(1 - t, 3.0);
        const fade = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84;
        for (const s of arc.stripes) {
          s.mesh.rotation.y = THREE.MathUtils.lerp(s.startSweep, s.endSweep, easeOut);
          s.mesh.scale.setScalar(THREE.MathUtils.lerp(s.startScale, s.endScale, easeOut));
          (s.mesh.material as THREE.MeshBasicMaterial).opacity =
            s.baseOpacity * Math.max(0, fade);
        }
      }

      // Update 3D shuriken flick visuals
      for (let i = shurikensRef.current.length - 1; i >= 0; i--) {
        const sh = shurikensRef.current[i];
        sh.life += dt;
        if (sh.life >= sh.maxLife) {
          scene.remove(sh.mesh);
          disposeObjectTree(sh.mesh);
          shurikensRef.current.splice(i, 1);
          continue;
        }
        sh.mesh.position.x += sh.vx * dt;
        sh.mesh.position.y += sh.vy * dt;
        sh.mesh.position.z += sh.vz * dt;
        sh.mesh.rotation.y += dt * 24;
        const fade = 1 - sh.life / sh.maxLife;
        sh.mesh.scale.setScalar(0.85 + (1 - fade) * 0.25);
      }

      if (rigOverlayRef.current && rigOverlayRef.current.visible) {
        for (const item of rigJointNodesRef.current) {
          item.node.getWorldPosition(_jointWorldPos);
          item.marker.position.copy(_jointWorldPos);
        }
      }
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    const handleResize = () => {
      if (disposed || !container) return;
      const nextW = Math.max(1, container.clientWidth);
      const nextH = Math.max(1, container.clientHeight);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      controlsRef.current = null;
      clearPreviewVfx();
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      actionsRef.current.clear();
      currentActionRef.current = null;
      rigJointNodesRef.current = [];
      handRNodeRef.current = null;
      disposeObjectTree(scene);
      sceneRef.current = null;
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [clearPreviewVfx, spawnPreviewShuriken, spawnPreviewSlashArc, startClipSmooth]);

  // Load procedural or custom GLB model into the preview stage
  useEffect(() => {
    const holder = modelHolderRef.current;
    const rigOverlay = rigOverlayRef.current;
    if (!holder || !rigOverlay) return;

    let cancelled = false;

    const handleMixerFinished = (e: { action: THREE.AnimationAction }) => {
      if (e.action !== currentActionRef.current) return;
      const finishedName = e.action.getClip().name;
      if (CONTINUOUS_CLIPS.has(finishedName)) return;
      if (loopPhaseRef.current !== 'playing') return;

      loopPhaseRef.current = 'holding';
      phaseTimerRef.current =
        finishedName === 'Death' || finishedName === 'DeathBack' ? 0.65 : 0.22;
    };

    const installPreviewModel = (sceneRoot: THREE.Object3D, animations: THREE.AnimationClip[]) => {
      if (cancelled) return;

      clearPreviewVfx();
      if (mixerRef.current) {
        mixerRef.current.removeEventListener('finished', handleMixerFinished);
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      actionsRef.current.clear();
      currentActionRef.current = null;
      handRNodeRef.current = null;

      while (holder.children.length > 0) {
        const child = holder.children[0];
        holder.remove(child);
        disposeObjectTree(child);
      }

      for (const item of rigJointNodesRef.current) {
        rigOverlay.remove(item.marker);
        item.marker.geometry.dispose();
        (item.marker.material as THREE.Material).dispose();
      }
      rigJointNodesRef.current = [];

      const jointGeo = new THREE.SphereGeometry(0.022, 8, 8);
      const jointMat = new THREE.MeshBasicMaterial({
        color: 0xf4c95d,
        depthTest: false,
        transparent: true,
        opacity: 0.9,
      });

      const foundJoints = new Set<string>();
      sceneRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = !isSoftwareGlRef.current;
          mesh.receiveShadow = true;
        }
        if (obj.name === 'HandR' && !handRNodeRef.current) {
          handRNodeRef.current = obj;
        }
        if (
          obj.name &&
          (RIG_JOINT_NAMES as readonly string[]).includes(obj.name) &&
          !foundJoints.has(obj.name)
        ) {
          foundJoints.add(obj.name);
          const marker = new THREE.Mesh(jointGeo.clone(), jointMat.clone());
          marker.renderOrder = 10;
          rigOverlay.add(marker);
          rigJointNodesRef.current.push({ node: obj, marker });
        }
      });
      jointGeo.dispose();
      jointMat.dispose();

      // Ground flush at y = 0 on the pedestal
      const box = new THREE.Box3().setFromObject(sceneRoot);
      if (Number.isFinite(box.min.y)) {
        sceneRoot.position.y -= box.min.y;
      }
      holder.add(sceneRoot);

      const mixer = new THREE.AnimationMixer(sceneRoot);
      mixer.addEventListener('finished', handleMixerFinished);
      mixerRef.current = mixer;

      const clipNames: string[] = [];
      for (const clip of animations) {
        const action = mixer.clipAction(clip);
        actionsRef.current.set(clip.name, action);
        clipNames.push(clip.name);
      }

      const ordered = ALL_SHOWCASE_CLIPS.filter((name) => actionsRef.current.has(name));
      const extras = clipNames.filter(
        (name) => !(ALL_SHOWCASE_CLIPS as readonly string[]).includes(name),
      );
      const nextList = [...ordered, ...extras];
      setAvailableClips(nextList.length > 0 ? nextList : ['Idle']);

      const desiredClip = actionsRef.current.has(activeClipRef.current)
        ? activeClipRef.current
        : nextList[0] ?? 'Idle';
      if (desiredClip !== activeClipRef.current) {
        setActiveClip(desiredClip);
      }
      startClipSmooth(desiredClip, 0.22);
    };

    const loadModel = async () => {
      if (modelPayload.kind === 'file') {
        try {
          const buffer = await modelPayload.file.arrayBuffer();
          const loader = new GLTFLoader();
          const gltf = await new Promise<GLTF>((resolve, reject) => {
            loader.parse(buffer, '', resolve, reject);
          });
          installPreviewModel(gltf.scene, gltf.animations);
          return;
        } catch {
          // Fall back to procedural rig if custom file fails
        }
      } else if (modelPayload.kind === 'url') {
        const safeUrl = modelPayload.url.trim();
        if (safeUrl) {
          try {
            const loader = new GLTFLoader();
            loader.setCrossOrigin('anonymous');
            const gltf = await new Promise<GLTF>((resolve, reject) => {
              loader.load(safeUrl, resolve, undefined, reject);
            });
            installPreviewModel(gltf.scene, gltf.animations);
            return;
          } catch {
            // Fall back to procedural rig
          }
        }
      }

      const bundle = createProceduralNinjaBundle();
      installPreviewModel(bundle.scene, bundle.animations);
    };

    void loadModel();

    return () => {
      cancelled = true;
      if (mixerRef.current) {
        mixerRef.current.removeEventListener('finished', handleMixerFinished);
      }
    };
  }, [clearPreviewVfx, modelPayload, startClipSmooth]);

  const activeIndex = Math.max(0, availableClips.indexOf(activeClip));
  const prevClipName =
    availableClips[(activeIndex - 1 + availableClips.length) % Math.max(1, availableClips.length)] ??
    '';
  const nextClipName =
    availableClips[(activeIndex + 1) % Math.max(1, availableClips.length)] ?? '';

  const handleSwipePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    swipeStartXRef.current = e.clientX;
    swipePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSwipePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartXRef.current === null || swipePointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - swipeStartXRef.current;
    setSwipeOffsetPx(THREE.MathUtils.clamp(dx * 0.45, -42, 42));
  };

  const handleSwipePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartXRef.current === null || swipePointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    swipePointerIdRef.current = null;
    setSwipeOffsetPx(0);
    if (dx <= -26) {
      swipeMove(1);
    } else if (dx >= 26) {
      swipeMove(-1);
    }
  };

  return (
    <div className="rounded-lg border border-[#e5a93c]/30 bg-[#15110e] overflow-hidden">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#1b1714] border-b border-[#f4efe4]/10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-[#e5a93c] tracking-wide truncate">
            3D Skin Preview
          </span>
          <span className="text-[10px] text-[#9e9483] truncate hidden sm:inline">
            Drag 3D to orbit · Swipe moves below
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsPlaying((v) => !v)}
            title={isPlaying ? 'Pause animation' : 'Play animation'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border border-[#f4efe4]/15 bg-[#241f1b] text-[#dfd5c3] hover:bg-[#2f2823] transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => setAutoSwipe((v) => !v)}
            title="Auto-cycle through all moves smoothly"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
              autoSwipe
                ? 'border-[#e5a93c]/45 bg-[#e5a93c]/15 text-[#f4c95d]'
                : 'border-[#f4efe4]/15 bg-[#241f1b] text-[#b8ae9c] hover:text-[#f4efe4]'
            }`}
          >
            <Repeat className="w-3 h-3" />
            Auto
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            title="Toggle turntable rotation"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
              autoRotate
                ? 'border-[#e5a93c]/45 bg-[#e5a93c]/15 text-[#f4c95d]'
                : 'border-[#f4efe4]/15 bg-[#241f1b] text-[#b8ae9c] hover:text-[#f4efe4]'
            }`}
          >
            <RotateCw className="w-3 h-3" />
            Orbit
          </button>
          <button
            type="button"
            onClick={() => setShowRigOverlay((v) => !v)}
            title="Show +Z axes & target bone pivots"
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors cursor-pointer ${
              showRigOverlay
                ? 'border-[#e5a93c]/45 bg-[#e5a93c]/15 text-[#f4c95d]'
                : 'border-[#f4efe4]/15 bg-[#241f1b] text-[#b8ae9c] hover:text-[#f4efe4]'
            }`}
          >
            <Eye className="w-3 h-3" />
            Rig
          </button>
        </div>
      </div>

      {/* Isolated WebGL Viewport */}
      <div className="relative h-[220px] sm:h-[245px] w-full">
        <div ref={mountRef} className="w-full h-full" />

        <div className="pointer-events-none absolute top-2 left-2.5 px-2 py-0.5 rounded bg-[#181411]/85 border border-[#f4efe4]/12 text-[10px] font-mono-nums text-[#cfc5b2]">
          Move <span className="text-[#f4c95d] font-semibold">{activeIndex + 1}/{availableClips.length}</span> ·{' '}
          <span className="text-[#f4efe4] font-semibold">{activeClip}</span> · +Z Front
        </div>
      </div>

      {/* Swipe Move Deck + All Moves Visible Grid */}
      <div className="p-2 bg-[#181411] border-t border-[#f4efe4]/10 space-y-2">
        {/* Touch/Drag Swipe Strip */}
        <div
          role="region"
          aria-label="Swipe between character moves"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              swipeMove(-1);
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              swipeMove(1);
            }
          }}
          onPointerDown={handleSwipePointerDown}
          onPointerMove={handleSwipePointerMove}
          onPointerUp={handleSwipePointerEnd}
          onPointerCancel={handleSwipePointerEnd}
          className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-md bg-[#211c18] border border-[#f4efe4]/12 touch-pan-y select-none cursor-grab active:cursor-grabbing focus:outline-none focus:border-[#e5a93c]/60"
        >
          <button
            type="button"
            onClick={() => swipeMove(-1)}
            aria-label={`Previous move (${prevClipName})`}
            className="inline-flex items-center justify-center h-6 w-7 rounded bg-[#2a231e] hover:bg-[#382e27] text-[#dfd5c3] transition-colors shrink-0 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div
            style={{
              transform: `translateX(${swipeOffsetPx}px)`,
              transition: swipeOffsetPx === 0 ? 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none',
            }}
            className="flex-1 flex items-center justify-center gap-2 min-w-0 overflow-hidden text-[10px] font-mono-nums"
          >
            <span className="text-[#8e8474] truncate hidden sm:inline">{prevClipName}</span>
            <span className="text-[#6f675a] hidden sm:inline">‹</span>
            <span
              key={activeClip}
              className="animate-sign-in px-2.5 py-0.5 rounded bg-[#c9402b] text-[#f4efe4] font-semibold truncate"
            >
              {activeClip}
            </span>
            <span className="text-[#6f675a] hidden sm:inline">›</span>
            <span className="text-[#8e8474] truncate hidden sm:inline">{nextClipName}</span>
          </div>

          <button
            type="button"
            onClick={() => swipeMove(1)}
            aria-label={`Next move (${nextClipName})`}
            className="inline-flex items-center justify-center h-6 w-7 rounded bg-[#2a231e] hover:bg-[#382e27] text-[#dfd5c3] transition-colors shrink-0 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* All Moves Visibly Displayed Without Horizontal Clipping */}
        <div className="flex flex-wrap gap-1">
          {availableClips.map((clipName) => {
            const selected = clipName === activeClip;
            return (
              <button
                key={clipName}
                type="button"
                onClick={() => {
                  setActiveClip(clipName);
                  setIsPlaying(true);
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-mono-nums whitespace-nowrap transition-all duration-200 ease-out cursor-pointer ${
                  selected
                    ? 'bg-[#c9402b] text-[#f4efe4] font-semibold shadow-sm scale-[1.03]'
                    : 'bg-[#241f1b] text-[#cfc5b2] hover:bg-[#312a24] hover:text-[#f4efe4]'
                }`}
              >
                {clipName}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

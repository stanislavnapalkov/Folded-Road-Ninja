import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createProceduralNinjaBundle } from '../character/proceduralNinjaModel';
import { soundEngine } from './audio';
import { addInkOutline, disposeObjectTree, ORIGAMI_RED } from './materials';
import { BuiltEnvironment, buildStageEnvironment } from './models/environmentBuilder';
import { createOrigamiEnemyVisual, OrigamiEnemyVisual } from './models/origamiEnemies';
import { ParticleSystem } from './particles';
import { loadMouseSensitivity, STAGES } from './stages';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  EnemyType,
  FloatingCallout,
  HudSnapshot,
  PlayStyle,
  RankTitle,
  ScoreBreakdown,
  StageConfig,
  StageResult,
  ThreatIndicator,
} from './types';

interface ActiveEnemy {
  id: number;
  type: EnemyType;
  visual: OrigamiEnemyVisual;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  stunTimer: number;
  hitFlash: number;
  attackCooldown: number;
  lanePhase: number;
  alive: boolean;
}

interface ActiveShuriken {
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

interface SpawnQueueItem {
  type: EnemyType;
  delay: number;
  laneSpread: number;
  speedMultiplier: number;
}

interface SlashStripe {
  mesh: THREE.Mesh;
  startSweep: number;
  endSweep: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface ActiveSlashArc {
  root: THREE.Group;
  stripes: SlashStripe[];
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onCallout: (callout: FloatingCallout) => void;
  onStageEnd: (result: StageResult) => void;
  onContextLost: (lost: boolean) => void;
}

const STEP = 1 / 60;
const MAX_FRAME_DT = 0.1;
const CROSSFADE_SEC = 0.2;
const ROAD_SURFACE_Y = 0.12;
const TARGET_BONES = ['HandR', 'HandL', 'Head', 'Chest', 'Sword', 'Katana'] as const;

const _projVec = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _lookDesired = new THREE.Vector3();
const _handWorldPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _aimTarget = new THREE.Vector3();

export class FoldedRoadEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: ProceduralTextureSet;
  private readonly particles: ParticleSystem;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private envSceneGroup = new THREE.Group();
  private builtEnv: BuiltEnvironment | null = null;

  // GLB / Procedural Ninja Character + AnimationMixer
  private readonly characterPivot = new THREE.Group();
  private readonly visualRollPivot = new THREE.Group();
  private modelRoot: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentAction: THREE.AnimationAction | null = null;
  private modelSource: 'glb' | 'fallback' = 'fallback';
  private modelStatusText = 'Loading /folded-road-ninja.glb…';
  private foundBones: string[] = [];
  private boneMap = new Map<string, THREE.Object3D>();
  private hasNativeUkemiClip = false;
  private hasNativeSomersaultClip = false;
  private hasNativeTackleClip = false;
  private hasNativeDeathClip = false;
  private hasNativeDeathBackClip = false;
  private hasNativeVictoryClip = false;
  private ukemiUsesNativeClip = false;

  private stage: StageConfig = STAGES[0];
  private running = false;
  private paused = false;
  private disposed = false;
  private frameId = 0;
  private accumulator = 0;
  private lastPerfNow = 0;
  private simTime = 0;
  private hudSyncTimer = 0;
  private hitStopTimer = 0;

  // Player state (+Z facing in local space)
  private playerX = 0;
  private playerY = 0;
  private playerZ = 6.5;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private playerYaw = Math.PI; // Facing -Z down the road toward enemies
  private isGrounded = true;
  private jumpCount = 0;
  private crouching = false;
  private crouchCamOffset = 0;
  private playerHp = 3;
  private readonly playerMaxHp = 3;
  private playerInvuln = 0;
  private playerHurtFlash = 0;

  private actionLock:
    | 'none'
    | 'slash'
    | 'throw'
    | 'jump'
    | 'somersault'
    | 'ukemi'
    | 'tackle'
    | 'unfold'
    | 'death'
    | 'victory' = 'none';
  private stanceTimer = 0;
  private somersaultTimer = 0;
  private readonly somersaultDuration = 0.46;
  private ukemiTimer = 0;
  private readonly ukemiDuration = 0.42;
  private ukemiDirX = 0;
  private ukemiDirZ = -1;
  private ukemiSide: 'front' | 'back' | 'left' | 'right' = 'front';
  private tackleTimer = 0;
  private readonly tackleDuration = 0.36;
  private tackleCooldown = 0;
  private readonly tackleMaxCooldown = 1.6;
  private tackleSlidePuffTimer = 0;
  private tackleDirX = 0;
  private tackleDirZ = -1;
  private tackleHitIds = new Set<number>();
  private slashComboStep = 0;
  private slashResetTimer = 0;
  private runSlashComboStep = 0;
  private runStamina = 3.0;
  private readonly runMaxStamina = 3.0;
  private runRegenDelay = 0;
  private runExhausted = false;
  private runActive = false;
  private actionInRunMode = false;
  private aimOnTarget = false;

  private shurikenAmmo = 6;
  private readonly maxShurikenAmmo = 6;
  private shurikenRegenTimer = 0;
  private shurikenCooldown = 0;
  private slashCooldown = 0;
  private unfoldCooldown = 0;
  private smokeCooldown = 0;
  private readonly smokeMaxCooldown = 14;
  private smokeActiveTimer = 0;
  private smokeEmitTimer = 0;
  private smokeOriginX = 0;
  private smokeOriginZ = 0;
  private smokeBubbleMesh: THREE.Mesh;
  private smokeFloorMesh: THREE.Mesh;

  // Over-the-shoulder Camera: 2.6 m behind, 0.6 m right, pointer lock orbit
  private camYaw = Math.PI; // Looking -Z down the road
  private camPitch = 0.24;
  private smoothedCamPos = new THREE.Vector3(0.6, 2.0, 9.1);
  private smoothedLookAt = new THREE.Vector3(0, 1.0, 4.0);
  private cameraShake = 0;
  private cameraZoomKick = 0;
  private pointerLocked = false;
  private draggingOrbit = false;
  private orbitPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mouseSensitivity = loadMouseSensitivity();

  // Stage & Wave state
  private waveIndex = 0;
  private waveSpawnQueue: SpawnQueueItem[] = [];
  private waveSpawnTimer = 0;
  private waveBannerText: string | null = null;
  private waveBannerTimer = 0;
  private waveTransitionTimer = 0;
  private stageFinished = false;
  private pendingEnd: {
    victory: boolean;
    reason: string;
    timer: number;
    deathPose: 'facedown' | 'back';
  } | null = null;
  private shrineHp = 5;
  private elapsedSeconds = 0;

  // Entities
  private nextEntityId = 1;
  private enemies: ActiveEnemy[] = [];
  private shurikens: ActiveShuriken[] = [];
  private slashArcs: ActiveSlashArc[] = [];
  private readonly shurikenSharedGeo: THREE.BufferGeometry;
  private readonly shurikenSharedMat: THREE.MeshStandardMaterial;

  // Scoring
  private score: ScoreBreakdown = this.emptyScore();
  private comboResetTimer = 0;

  // Input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveZ = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.15, 160);
    this.updateCameraProjection(width, height);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Hemisphere + Directional light with soft shadows
    this.hemiLight = new THREE.HemisphereLight(0xfff4dd, 0x636846, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe3b5, 1.65);
    this.keyLight.position.set(12, 22, 14);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.width = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.height = this.isSoftwareGl ? 1024 : 2048;
    const d = 22;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 60;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.keyLight.shadow.radius = 3.5;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0xc2d5f0, 0.42);
    rimLight.position.set(-14, 12, -18);
    this.scene.add(rimLight);

    this.scene.add(this.envSceneGroup);

    this.particles = new ParticleSystem();
    this.scene.add(this.particles.group);

    this.characterPivot.add(this.visualRollPivot);
    this.scene.add(this.characterPivot);

    this.smokeBubbleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.4, 0.24, 28, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x26221f,
        transparent: true,
        opacity: 0.56,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.smokeBubbleMesh.visible = false;
    this.scene.add(this.smokeBubbleMesh);

    this.smokeFloorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(5.25, 28),
      new THREE.MeshBasicMaterial({
        color: 0x1b1816,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      }),
    );
    this.smokeFloorMesh.rotation.x = -Math.PI / 2;
    this.smokeFloorMesh.visible = false;
    this.scene.add(this.smokeFloorMesh);

    this.shurikenSharedGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.shurikenSharedMat = new THREE.MeshStandardMaterial({
      color: 0x201d1c,
      metalness: 0.78,
      roughness: 0.28,
    });

    this.attachEvents();
    this.loadGlbUrl('/folded-road-ninja.glb');
    this.loadStage(1, false);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private validateModelUrl(raw: string): string | null {
    const candidate = raw.trim() || '/folded-road-ninja.glb';
    if (candidate.startsWith('/')) {
      if (candidate.startsWith('//')) return null;
      const pathname = candidate.split('?')[0].split('#')[0].toLowerCase();
      return pathname.endsWith('.glb') || pathname.endsWith('.gltf') ? candidate : null;
    }
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:') return null;
      const pathname = parsed.pathname.toLowerCase();
      return pathname.endsWith('.glb') || pathname.endsWith('.gltf') ? parsed.toString() : null;
    } catch {
      return null;
    }
  }

  public async loadGlbUrl(url: string): Promise<void> {
    const safeUrl = this.validateModelUrl(url);
    if (!safeUrl) {
      this.modelStatusText =
        'Blocked unsafe URL — use a local path (/model.glb) or https:// link ending in .glb/.gltf';
      if (!this.modelRoot) {
        const fallback = createProceduralNinjaBundle();
        this.installCharacterModel(
          fallback.scene,
          fallback.animations,
          'fallback',
          this.modelStatusText,
        );
      } else {
        this.emitHud();
      }
      return;
    }

    this.modelStatusText = `Loading ${safeUrl}…`;
    this.emitHud();

    const loader = new GLTFLoader();
    loader.setCrossOrigin('anonymous');
    try {
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        loader.load(safeUrl, resolve, undefined, reject);
      });
      if (this.disposed) return;
      this.installCharacterModel(gltf.scene, gltf.animations, 'glb', `Loaded ${safeUrl}`);
    } catch {
      if (this.disposed) return;
      const fallback = createProceduralNinjaBundle();
      this.installCharacterModel(
        fallback.scene,
        fallback.animations,
        'fallback',
        `${safeUrl} not hosted — using 1.36m chibi ninja`,
      );
    }
  }

  public async loadGlbFile(file: File): Promise<void> {
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.glb') && !lowerName.endsWith('.gltf')) {
      this.modelStatusText = 'Only .glb or .gltf model files are supported';
      this.emitHud();
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      this.modelStatusText = 'Model file exceeds 50 MB limit';
      this.emitHud();
      return;
    }

    this.modelStatusText = `Parsing ${file.name}…`;
    this.emitHud();
    try {
      const buffer = await file.arrayBuffer();
      const loader = new GLTFLoader();
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        loader.parse(buffer, '', resolve, reject);
      });
      if (this.disposed) return;
      this.installCharacterModel(gltf.scene, gltf.animations, 'glb', `Loaded ${file.name}`);
    } catch (err) {
      this.modelStatusText = `Failed to parse ${file.name}: ${
        err instanceof Error ? err.message : 'invalid GLB'
      }`;
      this.emitHud();
    }
  }

  private installCharacterModel(
    sceneRoot: THREE.Object3D,
    animations: THREE.AnimationClip[],
    source: 'glb' | 'fallback',
    statusText: string,
  ): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.removeEventListener('finished', this.handleMixerFinished);
      this.mixer = null;
    }
    if (this.modelRoot) {
      this.visualRollPivot.remove(this.modelRoot);
    }
    this.actions.clear();
    this.boneMap.clear();
    this.currentAction = null;

    this.modelRoot = sceneRoot;
    this.modelSource = source;
    this.modelStatusText = statusText;

    const found: string[] = [];
    sceneRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
      if (obj.name) {
        for (const target of TARGET_BONES) {
          if (obj.name === target && !this.boneMap.has(target)) {
            this.boneMap.set(target, obj);
            found.push(target);
          }
        }
      }
    });
    this.foundBones = found;

    // Ground character flush at y=0
    const box = new THREE.Box3().setFromObject(sceneRoot);
    if (Number.isFinite(box.min.y)) {
      sceneRoot.position.y -= box.min.y;
    }
    this.visualRollPivot.add(sceneRoot);

    const mixer = new THREE.AnimationMixer(sceneRoot);
    mixer.addEventListener('finished', this.handleMixerFinished);
    this.mixer = mixer;

    for (const clip of animations) {
      const action = mixer.clipAction(clip);
      if (
        clip.name === 'Jump' ||
        clip.name === 'Somersault' ||
        clip.name === 'Slash' ||
        clip.name === 'Slash2' ||
        clip.name === 'Slash3' ||
        clip.name === 'AirSlash' ||
        clip.name === 'RunSlash' ||
        clip.name === 'RunSlash2' ||
        clip.name === 'Throw' ||
        clip.name === 'CrouchThrow' ||
        clip.name === 'RunThrow' ||
        clip.name === 'Tackle' ||
        clip.name === 'Ukemi' ||
        clip.name === 'UkemiBack' ||
        clip.name === 'UkemiLeft' ||
        clip.name === 'UkemiRight' ||
        clip.name === 'Death' ||
        clip.name === 'DeathBack'
      ) {
        action.loop = THREE.LoopOnce;
        action.clampWhenFinished = true;
      } else {
        action.loop = THREE.LoopRepeat;
      }
      this.actions.set(clip.name, action);
    }

    this.hasNativeUkemiClip = this.actions.has('Ukemi');
    this.hasNativeSomersaultClip = this.actions.has('Somersault');
    this.hasNativeTackleClip = this.actions.has('Tackle');
    this.hasNativeDeathClip = this.actions.has('Death');
    this.hasNativeDeathBackClip = this.actions.has('DeathBack');
    this.hasNativeVictoryClip = this.actions.has('Victory');

    const idleAction = this.actions.get('Idle') ?? this.actions.values().next().value;
    if (idleAction) {
      idleAction.reset().play();
      this.currentAction = idleAction;
    }

    this.emitHud();
  }

  private handleMixerFinished = (e: { action: THREE.AnimationAction }): void => {
    if (e.action !== this.currentAction) return;
    if (this.actionLock === 'death' || this.actionLock === 'victory') return;
    const finishedName = e.action.getClip().name;
    if (
      finishedName === 'Slash' ||
      finishedName === 'Slash2' ||
      finishedName === 'Slash3' ||
      finishedName === 'AirSlash' ||
      finishedName === 'RunSlash' ||
      finishedName === 'RunSlash2'
    ) {
      if (!this.isGrounded) {
        if (this.somersaultTimer > 0) {
          this.actionLock = 'somersault';
          this.crossfadeTo('Somersault');
        } else {
          this.actionLock = 'jump';
          this.crossfadeTo('Jump');
          const jumpAction = this.actions.get('Jump');
          if (jumpAction) jumpAction.time = 0.24;
        }
      } else {
        this.actionLock = 'none';
        const isRunSlashFinish = finishedName === 'RunSlash' || finishedName === 'RunSlash2';
        this.actionInRunMode = false;
        const { hasInput } = this.computeMoveVector();
        if (hasInput && isRunSlashFinish) {
          this.stanceTimer = 0;
          this.pickLocomotionClip();
        } else {
          this.stanceTimer = 2.0;
          this.crossfadeTo('Stance');
        }
      }
    } else if (
      finishedName === 'Throw' ||
      finishedName === 'CrouchThrow' ||
      finishedName === 'RunThrow'
    ) {
      if (!this.isGrounded) {
        if (this.somersaultTimer > 0) {
          this.actionLock = 'somersault';
          this.crossfadeTo('Somersault');
        } else {
          this.actionLock = 'jump';
          this.crossfadeTo('Jump');
          const jumpAction = this.actions.get('Jump');
          if (jumpAction) jumpAction.time = 0.24;
        }
      } else {
        this.actionLock = 'none';
        this.actionInRunMode = false;
        this.pickLocomotionClip();
      }
    } else if (finishedName === 'Jump') {
      if (this.isGrounded) {
        this.actionLock = 'none';
        this.pickLocomotionClip();
      }
    } else if (finishedName === 'Somersault') {
      if (this.isGrounded) {
        this.actionLock = 'none';
        this.pickLocomotionClip();
      } else if (this.actionLock === 'somersault' && this.somersaultTimer <= 0) {
        this.actionLock = 'jump';
        this.crossfadeTo('Jump');
        const jumpAction = this.actions.get('Jump');
        if (jumpAction) jumpAction.time = 0.24;
      }
    } else if (finishedName === 'Tackle') {
      if (this.tackleTimer <= 0 && this.actionLock === 'tackle') {
        this.actionLock = 'none';
        this.pickLocomotionClip();
      }
    } else if (
      finishedName === 'Ukemi' ||
      finishedName === 'UkemiBack' ||
      finishedName === 'UkemiLeft' ||
      finishedName === 'UkemiRight'
    ) {
      if (this.ukemiTimer <= 0 && this.actionLock === 'ukemi') {
        this.actionLock = 'none';
        this.pickLocomotionClip();
      }
    }
  };

  private crossfadeTo(clipName: string, forceRestart = false): void {
    const next = this.actions.get(clipName);
    if (!next) return;
    if (!forceRestart && this.currentAction === next && next.isRunning()) return;

    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);

    if (
      clipName === 'Jump' ||
      clipName === 'Somersault' ||
      clipName === 'Slash' ||
      clipName === 'Slash2' ||
      clipName === 'Slash3' ||
      clipName === 'AirSlash' ||
      clipName === 'RunSlash' ||
      clipName === 'RunSlash2' ||
      clipName === 'Throw' ||
      clipName === 'CrouchThrow' ||
      clipName === 'RunThrow' ||
      clipName === 'Tackle' ||
      clipName === 'Ukemi' ||
      clipName === 'UkemiBack' ||
      clipName === 'UkemiLeft' ||
      clipName === 'UkemiRight' ||
      clipName === 'Death' ||
      clipName === 'DeathBack'
    ) {
      next.loop = THREE.LoopOnce;
      next.clampWhenFinished = true;
    } else {
      next.loop = THREE.LoopRepeat;
      next.clampWhenFinished = false;
    }

    next.play();
    if (this.currentAction && this.currentAction !== next) {
      this.currentAction.crossFadeTo(next, CROSSFADE_SEC, true);
    }
    this.currentAction = next;
  }

  private emptyScore(): ScoreBreakdown {
    return {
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
    };
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleWindowBlur = (): void => {
    this.keys.clear();
    this.draggingOrbit = false;
    this.orbitPointerId = null;
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private updateCameraProjection(width: number, height: number): void {
    const aspect = Math.max(0.35, width / Math.max(1, height));
    this.camera.aspect = width / Math.max(1, height);
    this.camera.fov =
      aspect < 1 ? THREE.MathUtils.clamp(52 / Math.pow(aspect, 0.45), 52, 74) : 52;
    this.camera.updateProjectionMatrix();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.updateCameraProjection(width, height);
    this.renderer.setSize(width, height);
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (!this.pointerLocked) {
      this.draggingOrbit = false;
    }
    this.emitHud();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (
      document.activeElement &&
      ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
    ) {
      return;
    }

    const code = e.code;
    if (
      ['Space', 'CapsLock', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) &&
      this.running &&
      !this.paused
    ) {
      e.preventDefault();
    }

    const firstPress = !this.keys.has(code);
    this.keys.add(code);

    if (!this.running || this.paused || this.stageFinished || !firstPress) return;
    soundEngine.unlock();

    if (code === 'Space') this.triggerJump();
    if (code === 'KeyC') {
      this.crouching = !this.crouching;
      this.stanceTimer = 0;
      if (this.actionLock === 'none') this.pickLocomotionClip();
      this.emitHud();
    }
    if (code === 'KeyF') this.triggerShuriken();
    if (code === 'KeyE' || code === 'KeyJ') this.triggerSlash();
    if (code === 'KeyQ' || code === 'ShiftLeft' || code === 'ShiftRight') this.triggerUkemy();
    if (code === 'KeyR' || code === 'KeyX') this.triggerTackle();
    if (code === 'KeyG') this.triggerSmoke();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.running || this.paused || this.stageFinished) return;
    soundEngine.unlock();

    const canvas = this.renderer.domElement;
    if (!this.pointerLocked && e.pointerType === 'mouse') {
      try {
        canvas.requestPointerLock();
      } catch {
        // Fallback drag orbit works
      }
    }

    if (e.button === 0) {
      if (e.pointerType === 'mouse') {
        this.triggerSlash();
        if (!this.pointerLocked) {
          this.draggingOrbit = true;
          this.orbitPointerId = e.pointerId;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
        }
      } else if (this.orbitPointerId === null) {
        this.draggingOrbit = true;
        this.orbitPointerId = e.pointerId;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    } else if (e.button === 2) {
      this.triggerShuriken();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.running || this.paused) return;
    if (this.pointerLocked) {
      const sens = this.mouseSensitivity;
      this.camYaw -= e.movementX * 0.00145 * sens;
      this.camPitch = THREE.MathUtils.clamp(
        this.camPitch + e.movementY * 0.00115 * sens,
        -0.38,
        0.72,
      );
    } else if (this.draggingOrbit && e.pointerId === this.orbitPointerId) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const isMouse = e.pointerType === 'mouse';
      const yawScale = isMouse ? 0.0021 * this.mouseSensitivity : 0.0028;
      const pitchScale = isMouse ? 0.0017 * this.mouseSensitivity : 0.0022;
      this.camYaw -= dx * yawScale;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * pitchScale, -0.38, 0.72);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.orbitPointerId === null || e.pointerId === this.orbitPointerId) {
      this.draggingOrbit = false;
      this.orbitPointerId = null;
    }
  };

  // External Touch & UI Triggers
  public setTouchMove(x: number, z: number): void {
    this.touchMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMoveZ = THREE.MathUtils.clamp(z, -1, 1);
  }

  public triggerJump(): void {
    if (!this.running || this.paused || this.stageFinished) return;
    if (this.actionLock === 'ukemi' || this.actionLock === 'tackle') return;
    soundEngine.unlock();

    if (this.isGrounded) {
      this.isGrounded = false;
      this.jumpCount = 1;
      this.crouching = false;
      this.playerVy = 7.3;
      this.stanceTimer = 0;
      this.actionLock = 'jump';
      this.actionInRunMode = false;
      this.crossfadeTo('Jump', true);
      this.particles.spawnSmokePuff(this.playerX, ROAD_SURFACE_Y + 0.06, this.playerZ, 5, 0xc8b898);
      this.emitHud();
      return;
    }

    // Double Jump -> Oni-style 360° Midair Somersault
    if (this.jumpCount === 1) {
      this.jumpCount = 2;
      this.crouching = false;
      this.playerVy = 6.95;
      this.stanceTimer = 0;
      this.somersaultTimer = this.somersaultDuration;
      this.actionLock = 'somersault';
      this.actionInRunMode = false;
      const { worldMoveX, worldMoveZ, hasInput } = this.computeMoveVector();
      if (hasInput) {
        const boost = Math.max(4.4, Math.hypot(this.playerVx, this.playerVz));
        this.playerVx = worldMoveX * boost;
        this.playerVz = worldMoveZ * boost;
        this.playerYaw = Math.atan2(worldMoveX, worldMoveZ);
      }
      if (this.hasNativeSomersaultClip) {
        this.crossfadeTo('Somersault', true);
      } else {
        this.crossfadeTo('Jump', true);
      }
      const airY = ROAD_SURFACE_Y + this.playerY + 0.35;
      this.particles.spawnShockRing(this.playerX, airY, this.playerZ, 0xfaf7f0);
      this.particles.spawnSmokePuff(this.playerX, airY, this.playerZ, 7, 0xeae2d0);
      soundEngine.playSomersault();
      this.emitHud();
    }
  }

  public triggerUkemy(): void {
    if (!this.running || this.paused || this.stageFinished) return;
    if (this.actionLock === 'ukemi' || this.actionLock === 'tackle') return;
    soundEngine.unlock();

    const candidate = this.findUnfoldCandidate();
    if (candidate && this.unfoldCooldown <= 0) {
      this.performUkemyUnfold(candidate);
      return;
    }

    this.stanceTimer = 0;
    this.somersaultTimer = 0;
    this.visualRollPivot.rotation.set(0, 0, 0);
    this.visualRollPivot.position.set(0, 0, 0);
    this.actionLock = 'ukemi';
    this.actionInRunMode = false;
    this.ukemiTimer = this.ukemiDuration;
    this.crouching = false;
    this.playerInvuln = Math.max(this.playerInvuln, 0.55);

    const { hasInput, inputX, inputForward } = this.computeMoveVector();
    let side: 'front' | 'back' | 'left' | 'right' = 'front';
    if (hasInput) {
      if (Math.abs(inputX) >= Math.abs(inputForward) - 0.05) {
        side = inputX < 0 ? 'left' : 'right';
      } else {
        side = inputForward < 0 ? 'back' : 'front';
      }
    }
    this.ukemiSide = side;

    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);

    if (side === 'front') {
      this.ukemiDirX = fwdX;
      this.ukemiDirZ = fwdZ;
    } else if (side === 'back') {
      this.ukemiDirX = -fwdX;
      this.ukemiDirZ = -fwdZ;
    } else if (side === 'left') {
      this.ukemiDirX = -rightX;
      this.ukemiDirZ = -rightZ;
    } else {
      this.ukemiDirX = rightX;
      this.ukemiDirZ = rightZ;
    }

    let clipName: string;
    if (side === 'back') {
      // Do not snap the ninja to face forward when pressing S + Ukemi
      const facingDotDir =
        Math.sin(this.playerYaw) * this.ukemiDirX + Math.cos(this.playerYaw) * this.ukemiDirZ;
      if (facingDotDir >= 0) {
        this.ukemiSide = 'front';
        clipName = 'Ukemi';
      } else {
        clipName = 'UkemiBack';
      }
    } else {
      // Keep ninja oriented toward combat direction so front/side Ukemy visibly rolls along that side
      this.playerYaw = this.camYaw;
      clipName = side === 'left' ? 'UkemiLeft' : side === 'right' ? 'UkemiRight' : 'Ukemi';
    }
    this.ukemiUsesNativeClip = this.actions.has(clipName);

    if (this.ukemiUsesNativeClip) {
      this.crossfadeTo(clipName, true);
    } else {
      this.crossfadeTo(this.actions.has('CrouchWalk') ? 'CrouchWalk' : 'Jump', true);
    }

    this.particles.spawnSmokePuff(this.playerX, ROAD_SURFACE_Y + 0.08, this.playerZ, 8, 0xd4c6aa);
    soundEngine.playSmokeWard();
    this.emitHud();
  }

  public triggerTackle(): void {
    if (!this.running || this.paused || this.stageFinished) return;
    if (this.tackleCooldown > 0 || this.actionLock === 'ukemi' || this.actionLock === 'tackle') {
      return;
    }
    soundEngine.unlock();

    this.tackleCooldown = this.tackleMaxCooldown;
    this.tackleTimer = this.tackleDuration;
    this.tackleSlidePuffTimer = 0;
    this.tackleHitIds.clear();
    this.crouching = false;
    this.stanceTimer = 0;
    this.somersaultTimer = 0;
    this.visualRollPivot.rotation.set(0, 0, 0);
    this.visualRollPivot.position.set(0, 0, 0);
    this.actionLock = 'tackle';
    this.actionInRunMode = false;
    this.playerInvuln = Math.max(this.playerInvuln, 0.38);

    // Slide along the ground
    if (this.playerY <= 0.45) {
      this.playerY = 0;
      this.playerVy = 0;
      this.isGrounded = true;
      this.jumpCount = 0;
    } else {
      this.playerVy = Math.min(this.playerVy, -9);
    }

    const { worldMoveX, worldMoveZ, hasInput } = this.computeMoveVector();
    if (hasInput) {
      this.tackleDirX = worldMoveX;
      this.tackleDirZ = worldMoveZ;
    } else {
      this.tackleDirX = Math.sin(this.camYaw);
      this.tackleDirZ = Math.cos(this.camYaw);
    }
    this.playerYaw = Math.atan2(this.tackleDirX, this.tackleDirZ);

    if (this.hasNativeTackleClip) {
      this.crossfadeTo('Tackle', true);
    } else {
      this.crossfadeTo(this.actions.has('CrouchWalk') ? 'CrouchWalk' : 'CrouchIdle', true);
    }

    this.particles.spawnSmokePuff(this.playerX, ROAD_SURFACE_Y + 0.05, this.playerZ, 8, 0xeae2d0);
    soundEngine.playTackleDash();
    this.emitHud();
  }

  public triggerShuriken(): void {
    if (!this.running || this.paused || this.stageFinished) return;
    if (
      this.shurikenCooldown > 0 ||
      this.shurikenAmmo <= 0 ||
      this.actionLock === 'tackle'
    ) {
      return;
    }
    soundEngine.unlock();
    this.performShurikenThrow();
  }

  public triggerSlash(): void {
    if (!this.running || this.paused || this.stageFinished) return;
    if (this.slashCooldown > 0 || this.actionLock === 'ukemi' || this.actionLock === 'tackle') {
      return;
    }
    soundEngine.unlock();
    this.performKatanaSlash();
  }

  public triggerSmoke(): void {
    if (!this.running || this.paused || this.stageFinished) return;
    if (this.smokeCooldown > 0) return;
    soundEngine.unlock();
    this.performSmokeWard();
  }

  public setMouseSensitivity(value: number): void {
    this.mouseSensitivity = THREE.MathUtils.clamp(value, 0.3, 2.0);
  }

  public setPaused(pause: boolean): void {
    this.paused = pause;
    if (pause) {
      this.keys.clear();
      this.draggingOrbit = false;
      this.orbitPointerId = null;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    }
  }

  public startStage(stageId: number): void {
    soundEngine.unlock();
    this.loadStage(stageId, true);
    soundEngine.playTaikoHit(true);
  }

  public stopToTitle(): void {
    this.running = false;
    this.paused = false;
    this.pendingEnd = null;
    this.keys.clear();
    this.draggingOrbit = false;
    this.orbitPointerId = null;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.loadStage(this.stage.id, false);
  }

  private loadStage(stageId: number, startActivePlay: boolean): void {
    const found = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
    this.stage = found;

    this.clearEntities();
    this.particles.clear();

    if (this.builtEnv) {
      this.envSceneGroup.remove(this.builtEnv.group);
      disposeObjectTree(this.builtEnv.group);
      this.builtEnv = null;
    }

    const pal = this.stage.palette;
    this.scene.background = new THREE.Color(pal.skyHex);
    this.scene.fog = new THREE.FogExp2(pal.fogHex, pal.fogDensity);
    this.hemiLight.color.set(pal.ambientSkyHex);
    this.hemiLight.groundColor.set(pal.ambientGroundHex);
    this.keyLight.color.set(pal.keyLightHex);
    this.keyLight.intensity = pal.keyLightIntensity;

    this.builtEnv = buildStageEnvironment(this.stage, this.textures, this.isSoftwareGl);
    this.envSceneGroup.add(this.builtEnv.group);

    this.playerX = 0;
    this.playerY = 0;
    this.playerZ = 6.5;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerYaw = Math.PI;
    this.camYaw = Math.PI;
    this.camPitch = 0.24;
    this.isGrounded = true;
    this.jumpCount = 0;
    this.crouching = false;
    this.crouchCamOffset = 0;
    this.playerHp = this.playerMaxHp;
    this.playerInvuln = 0;
    this.playerHurtFlash = 0;
    this.actionLock = 'none';
    this.stanceTimer = 0;
    this.somersaultTimer = 0;
    this.ukemiTimer = 0;
    this.ukemiSide = 'front';
    this.tackleTimer = 0;
    this.tackleCooldown = 0;
    this.tackleSlidePuffTimer = 0;
    this.tackleHitIds.clear();
    this.slashComboStep = 0;
    this.slashResetTimer = 0;
    this.runSlashComboStep = 0;
    this.runStamina = this.runMaxStamina;
    this.runRegenDelay = 0;
    this.runExhausted = false;
    this.runActive = false;
    this.actionInRunMode = false;
    this.aimOnTarget = false;
    this.visualRollPivot.rotation.set(0, 0, 0);
    this.visualRollPivot.position.set(0, 0, 0);

    this.shurikenAmmo = this.maxShurikenAmmo;
    this.shurikenRegenTimer = 0;
    this.shurikenCooldown = 0;
    this.slashCooldown = 0;
    this.unfoldCooldown = 0;
    this.smokeCooldown = 0;
    this.smokeActiveTimer = 0;
    this.smokeEmitTimer = 0;
    this.smokeBubbleMesh.visible = false;
    this.smokeFloorMesh.visible = false;

    this.smoothedCamPos.set(0.6, ROAD_SURFACE_Y + 2.0, 9.1);
    this.smoothedLookAt.set(0, ROAD_SURFACE_Y + 1.0, 3.0);
    this.cameraShake = 0;
    this.cameraZoomKick = 0;

    this.shrineHp = this.stage.shrineMaxHp;
    this.elapsedSeconds = 0;
    this.score = this.emptyScore();
    this.comboResetTimer = 0;
    this.waveTransitionTimer = 0;
    this.stageFinished = false;
    this.pendingEnd = null;
    this.paused = false;
    this.running = startActivePlay;

    this.characterPivot.position.set(this.playerX, ROAD_SURFACE_Y + this.playerY, this.playerZ);
    this.characterPivot.rotation.y = this.playerYaw;
    this.crossfadeTo('Idle');

    this.waveIndex = 0;
    if (startActivePlay) {
      this.beginWave(0);
    } else {
      this.waveSpawnQueue = [];
      this.waveBannerText = null;
      this.waveBannerTimer = 0;
    }

    this.emitHud();
  }

  private clearEntities(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.visual.root);
      disposeObjectTree(e.visual.root);
    }
    this.enemies = [];

    for (const s of this.shurikens) {
      this.scene.remove(s.mesh);
    }
    this.shurikens = [];

    for (const a of this.slashArcs) {
      this.scene.remove(a.root);
      for (const stripe of a.stripes) {
        stripe.mesh.geometry.dispose();
        (stripe.mesh.material as THREE.Material).dispose();
      }
    }
    this.slashArcs = [];
  }

  private beginWave(idx: number): void {
    this.waveIndex = idx;
    const wave = this.stage.waves[idx];
    if (!wave) return;

    this.waveSpawnQueue = [];
    for (const entry of wave.spawns) {
      for (let i = 0; i < entry.count; i++) {
        this.waveSpawnQueue.push({
          type: entry.type,
          delay: entry.interval,
          laneSpread: entry.laneSpread,
          speedMultiplier: entry.speedMultiplier ?? 1,
        });
      }
    }
    this.waveSpawnTimer = 0.65;
    this.waveBannerText = `Wave ${idx + 1}: ${wave.title} — ${wave.announcement}`;
    this.waveBannerTimer = 3.2;

    if (idx > 0) {
      this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 1);
      this.shurikenAmmo = Math.min(this.maxShurikenAmmo, this.shurikenAmmo + 3);
      soundEngine.playWaveTransition(idx, idx === this.stage.waves.length - 1);
    }
  }

  private spawnEnemy(item: SpawnQueueItem): void {
    const visual = createOrigamiEnemyVisual(item.type, this.textures);
    const roadHalf = this.stage.hasBridge ? 3.1 : 3.9;
    let x = (Math.random() - 0.5) * Math.min(item.laneSpread, roadHalf * 2);
    let z = -22.5 - Math.random() * 2.5;
    let y = ROAD_SURFACE_Y;

    let hp = 2;
    let speed = 2.6;
    let radius = 0.72;

    if (item.type === EnemyType.Crane) {
      hp = 2;
      speed = 2.5 * item.speedMultiplier;
      radius = 0.78;
    } else if (item.type === EnemyType.Fox) {
      hp = 2 + (this.stage.id >= 3 ? 1 : 0);
      speed = 3.35 * item.speedMultiplier;
      radius = 0.72;
    } else if (item.type === EnemyType.Koi) {
      hp = 1;
      speed = 3.0 * item.speedMultiplier;
      radius = 0.75;
      const side = Math.random() < 0.5 ? -1 : 1;
      x = side * (roadHalf + 2.6);
      z = -17 + Math.random() * 14;
      y = 0.04;
    } else if (item.type === EnemyType.Bat) {
      hp = 1;
      speed = 3.7 * item.speedMultiplier;
      radius = 0.68;
    } else if (item.type === EnemyType.Oni) {
      hp = 12;
      speed = 1.45 * item.speedMultiplier;
      radius = 1.45;
      x = 0;
      z = -21;
    }

    visual.root.position.set(x, y, z);
    this.scene.add(visual.root);
    this.particles.spawnShockRing(
      x,
      Math.max(ROAD_SURFACE_Y + 0.08, y + 0.1),
      z,
      item.type === EnemyType.Oni ? 0xe5a93c : ORIGAMI_RED,
    );

    this.enemies.push({
      id: this.nextEntityId++,
      type: item.type,
      visual,
      x,
      y,
      z,
      yaw: 0,
      hp,
      maxHp: hp,
      speed,
      radius,
      stunTimer: 0,
      hitFlash: 0,
      attackCooldown: 0.9,
      lanePhase: Math.random() * Math.PI * 2,
      alive: true,
    });
  }

  private startLoop(): void {
    this.lastPerfNow = performance.now();
    const tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const frameDt = Math.min((now - this.lastPerfNow) / 1000, MAX_FRAME_DT);
      this.lastPerfNow = now;

      if (!this.paused) {
        this.accumulator += frameDt;
        while (this.accumulator >= STEP) {
          this.fixedUpdate(STEP);
          this.accumulator -= STEP;
        }
      }

      this.renderFrame(frameDt);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private computeMoveVector(): {
    worldMoveX: number;
    worldMoveZ: number;
    hasInput: boolean;
    inputX: number;
    inputForward: number;
  } {
    let inputX = this.touchMoveX;
    let inputForward = -this.touchMoveZ;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputX += 1;

    const len = Math.hypot(inputX, inputForward);
    if (len < 0.05) {
      return { worldMoveX: 0, worldMoveZ: 0, hasInput: false, inputX: 0, inputForward: 0 };
    }

    const normX = len > 1 ? inputX / len : inputX;
    const normFwd = len > 1 ? inputForward / len : inputForward;

    _forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    _right.set(-Math.cos(this.camYaw), 0, Math.sin(this.camYaw));

    const worldMoveX = _forward.x * normFwd + _right.x * normX;
    const worldMoveZ = _forward.z * normFwd + _right.z * normX;
    const wLen = Math.hypot(worldMoveX, worldMoveZ) || 1;
    return {
      worldMoveX: worldMoveX / wLen,
      worldMoveZ: worldMoveZ / wLen,
      hasInput: true,
      inputX: normX,
      inputForward: normFwd,
    };
  }

  private pickLocomotionClip(): void {
    if (!this.isGrounded) return;
    const { hasInput } = this.computeMoveVector();
    const sprinting = this.runActive;

    if (this.crouching) {
      this.crossfadeTo(hasInput ? 'CrouchWalk' : 'CrouchIdle');
    } else if (hasInput) {
      this.crossfadeTo(sprinting ? 'Run' : 'Walk');
    } else if (this.stanceTimer > 0) {
      this.crossfadeTo('Stance');
    } else {
      this.crossfadeTo('Idle');
    }
  }

  private fixedUpdate(dt: number): void {
    this.simTime += dt;

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    if (this.pendingEnd) {
      this.pendingEnd.timer -= dt;
      if (this.mixer) this.mixer.update(dt);
      if (!this.pendingEnd.victory) {
        if (this.pendingEnd.deathPose === 'back' && !this.hasNativeDeathBackClip) {
          this.visualRollPivot.position.y = THREE.MathUtils.damp(
            this.visualRollPivot.position.y,
            0.16,
            12,
            dt,
          );
          this.visualRollPivot.rotation.x = THREE.MathUtils.damp(
            this.visualRollPivot.rotation.x,
            -Math.PI * 0.48,
            12,
            dt,
          );
        } else if (this.pendingEnd.deathPose === 'facedown' && !this.hasNativeDeathClip) {
          this.visualRollPivot.position.y = THREE.MathUtils.damp(
            this.visualRollPivot.position.y,
            -0.32,
            12,
            dt,
          );
          this.visualRollPivot.rotation.x = THREE.MathUtils.damp(
            this.visualRollPivot.rotation.x,
            Math.PI * 0.48,
            12,
            dt,
          );
        }
      }
      this.updateSlashArcs(dt);
      this.particles.update(dt);
      this.builtEnv?.update(dt, this.simTime, this.shrineHp, this.stage.shrineMaxHp);

      if (this.pendingEnd.timer <= 0) {
        const { victory, reason } = this.pendingEnd;
        this.pendingEnd = null;
        this.finalizeStageEnd(victory, reason);
      }
      return;
    }

    if (!this.running || this.stageFinished) {
      if (this.mixer) this.mixer.update(dt);
      this.builtEnv?.update(dt, this.simTime, this.shrineHp, this.stage.shrineMaxHp);
      return;
    }

    this.elapsedSeconds += dt;
    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBannerText = null;
    }

    if (this.playerInvuln > 0) this.playerInvuln -= dt;
    if (this.playerHurtFlash > 0) this.playerHurtFlash -= dt;
    if (this.shurikenCooldown > 0) this.shurikenCooldown -= dt;
    if (this.slashCooldown > 0) this.slashCooldown -= dt;
    if (this.tackleCooldown > 0) this.tackleCooldown = Math.max(0, this.tackleCooldown - dt);
    if (this.unfoldCooldown > 0) this.unfoldCooldown -= dt;
    if (this.smokeCooldown > 0) this.smokeCooldown -= dt;
    if (this.slashResetTimer > 0) {
      this.slashResetTimer -= dt;
      if (this.slashResetTimer <= 0) this.slashComboStep = 0;
    }
    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.score.combo = 0;
    }

    if (this.shurikenAmmo < this.maxShurikenAmmo) {
      this.shurikenRegenTimer += dt;
      if (this.shurikenRegenTimer >= 1.4) {
        this.shurikenRegenTimer = 0;
        this.shurikenAmmo++;
      }
    }

    if (this.smokeActiveTimer > 0) {
      this.smokeActiveTimer -= dt;
      const alphaScale = THREE.MathUtils.clamp(this.smokeActiveTimer / 1.1, 0, 1);

      this.smokeBubbleMesh.visible = true;
      this.smokeBubbleMesh.position.set(
        this.smokeOriginX,
        ROAD_SURFACE_Y + 0.12,
        this.smokeOriginZ,
      );
      this.smokeBubbleMesh.rotation.y += dt * 1.4;
      (this.smokeBubbleMesh.material as THREE.MeshBasicMaterial).opacity = 0.56 * alphaScale;

      this.smokeFloorMesh.visible = true;
      this.smokeFloorMesh.position.set(
        this.smokeOriginX,
        ROAD_SURFACE_Y + 0.03,
        this.smokeOriginZ,
      );
      (this.smokeFloorMesh.material as THREE.MeshBasicMaterial).opacity = 0.28 * alphaScale;

      this.smokeEmitTimer -= dt;
      if (this.smokeEmitTimer <= 0) {
        this.smokeEmitTimer = 0.11;
        this.particles.spawnSmokeZoneWisps(
          this.smokeOriginX,
          ROAD_SURFACE_Y + 0.08,
          this.smokeOriginZ,
          5.0,
          4,
        );
      }

      if (this.smokeActiveTimer <= 0) {
        this.smokeBubbleMesh.visible = false;
        this.smokeFloorMesh.visible = false;
      }
    }

    this.updatePlayer(dt);
    if (this.mixer) this.mixer.update(dt);
    this.updateWaves(dt);
    this.updateEnemies(dt);
    this.updateShurikens(dt);
    this.updateSlashArcs(dt);
    this.particles.update(dt);
    this.builtEnv?.update(dt, this.simTime, this.shrineHp, this.stage.shrineMaxHp);

    this.hudSyncTimer += dt;
    const hudInterval = this.runActive || this.runStamina < this.runMaxStamina ? 0.05 : 0.08;
    if (this.hudSyncTimer >= hudInterval) {
      this.hudSyncTimer = 0;
      this.aimOnTarget = this.computeCrosshairAim().onTarget;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number): void {
    const { worldMoveX, worldMoveZ, hasInput } = this.computeMoveVector();
    const capsHeld = this.keys.has('CapsLock');
    const groundedAttackStop =
      this.isGrounded &&
      (this.actionLock === 'slash' || this.actionLock === 'throw') &&
      !this.actionInRunMode;
    const canContinueSprint = this.runActive && this.runStamina > 0;
    const canStartSprint =
      !this.runActive && !this.runExhausted && this.runStamina >= this.runMaxStamina;
    const sprintingNow =
      capsHeld &&
      hasInput &&
      !groundedAttackStop &&
      this.actionLock !== 'ukemi' &&
      this.actionLock !== 'tackle' &&
      (this.isGrounded || this.runActive) &&
      (canContinueSprint || canStartSprint);

    if (sprintingNow) {
      this.runActive = true;
      this.runStamina = Math.max(0, this.runStamina - dt);
      this.runRegenDelay = 0;
      if (this.runStamina <= 0) {
        this.runActive = false;
        this.runExhausted = true;
      }
    } else {
      if (this.runActive && this.runStamina < this.runMaxStamina) {
        this.runExhausted = true;
      }
      this.runActive = false;
      if (this.runStamina < this.runMaxStamina) {
        this.runStamina = Math.min(
          this.runMaxStamina,
          this.runStamina + dt * (this.runMaxStamina / 13.0),
        );
        if (this.runStamina >= this.runMaxStamina) {
          this.runStamina = this.runMaxStamina;
          this.runExhausted = false;
        }
      } else if (this.runExhausted) {
        this.runExhausted = false;
      }
    }

    const runHeld = this.runActive;
    const roadLimitX = this.stage.hasBridge ? 3.35 : 4.25;

    if (this.actionLock === 'ukemi') {
      this.ukemiTimer -= dt;
      const t = 1 - Math.max(0, this.ukemiTimer / this.ukemiDuration);
      const speedCurve = Math.sin(t * Math.PI) * 1.2 + 0.35;
      this.playerVx = this.ukemiDirX * 7.6 * speedCurve;
      this.playerVz = this.ukemiDirZ * 7.6 * speedCurve;

      if (!this.ukemiUsesNativeClip) {
        this.visualRollPivot.position.y = Math.sin(t * Math.PI) * 0.26;
        if (this.ukemiSide === 'front') {
          this.visualRollPivot.rotation.set(t * Math.PI * 2, 0, 0);
        } else if (this.ukemiSide === 'back') {
          this.visualRollPivot.rotation.set(-t * Math.PI * 2, 0, 0);
        } else if (this.ukemiSide === 'left') {
          this.visualRollPivot.rotation.set(0, 0, -t * Math.PI * 2);
        } else {
          this.visualRollPivot.rotation.set(0, 0, t * Math.PI * 2);
        }
      }

      if (this.ukemiTimer <= 0) {
        this.actionLock = 'none';
        this.visualRollPivot.rotation.set(0, 0, 0);
        this.visualRollPivot.position.set(0, 0, 0);
        this.particles.spawnSmokePuff(
          this.playerX,
          ROAD_SURFACE_Y + 0.06,
          this.playerZ,
          5,
          0xd4c6aa,
        );
        this.pickLocomotionClip();
      }
    } else if (this.actionLock === 'tackle') {
      this.tackleTimer -= dt;
      if (this.playerY > 0) {
        this.playerY = Math.max(0, this.playerY - dt * 10);
        if (this.playerY === 0) {
          this.playerVy = 0;
          this.isGrounded = true;
          this.jumpCount = 0;
        }
      }

      const slideProgress = 1 - Math.max(0, this.tackleTimer / this.tackleDuration);
      const slideSpeed = THREE.MathUtils.lerp(13.4, 6.4, slideProgress);
      this.playerVx = this.tackleDirX * slideSpeed;
      this.playerVz = this.tackleDirZ * slideSpeed;

      if (!this.hasNativeTackleClip) {
        this.visualRollPivot.position.y = -0.24;
        this.visualRollPivot.rotation.x = -0.62;
      }

      this.tackleSlidePuffTimer -= dt;
      if (this.tackleSlidePuffTimer <= 0) {
        this.tackleSlidePuffTimer = 0.045;
        this.particles.spawnSmokePuff(
          this.playerX,
          ROAD_SURFACE_Y + 0.05,
          this.playerZ,
          4,
          0xd8cab0,
        );
      }

      for (const enemy of this.enemies) {
        if (!enemy.alive || this.tackleHitIds.has(enemy.id)) continue;
        const dist = Math.hypot(enemy.x - this.playerX, enemy.z - this.playerZ);
        const dy = Math.abs(this.playerY - (enemy.y - ROAD_SURFACE_Y));
        if (dist <= enemy.radius + 0.9 && dy <= 1.55) {
          this.tackleHitIds.add(enemy.id);
          const knock = enemy.type === EnemyType.Oni ? 1.25 : 3.2;
          enemy.x = THREE.MathUtils.clamp(
            enemy.x + this.tackleDirX * knock * 0.65,
            -roadLimitX,
            roadLimitX,
          );
          enemy.z = THREE.MathUtils.clamp(enemy.z + this.tackleDirZ * knock, -23.5, 10.6);
          enemy.stunTimer = Math.max(enemy.stunTimer, 3.0);
          this.particles.spawnShockRing(
            enemy.x,
            ROAD_SURFACE_Y + 0.08,
            enemy.z,
            0xfaf7f0,
          );
          soundEngine.playTackleImpact();
          this.hitStopTimer = 0.03;
          this.cameraShake = 0.16;
          this.damageEnemy(enemy, 1, 'tackle', true);
        }
      }

      if (this.tackleTimer <= 0) {
        this.actionLock = 'none';
        this.visualRollPivot.rotation.set(0, 0, 0);
        this.visualRollPivot.position.set(0, 0, 0);
        this.playerVx *= 0.45;
        this.playerVz *= 0.45;
        this.pickLocomotionClip();
      }
    } else {
      if (this.somersaultTimer > 0) {
        this.somersaultTimer -= dt;
        const t = 1 - Math.max(0, this.somersaultTimer / this.somersaultDuration);
        const spinAngle = t * Math.PI * 2;
        const pivotR = 0.48;
        this.visualRollPivot.rotation.x = spinAngle;
        this.visualRollPivot.position.y = pivotR * (1 - Math.cos(spinAngle));
        this.visualRollPivot.position.z = -pivotR * Math.sin(spinAngle);

        if (this.somersaultTimer <= 0) {
          this.somersaultTimer = 0;
          this.visualRollPivot.rotation.x = 0;
          this.visualRollPivot.position.set(0, 0, 0);
          if (this.actionLock === 'somersault') {
            if (this.isGrounded) {
              this.actionLock = 'none';
              this.pickLocomotionClip();
            } else {
              this.actionLock = 'jump';
              this.crossfadeTo('Jump');
              const jumpAction = this.actions.get('Jump');
              if (jumpAction) jumpAction.time = 0.24;
            }
          }
        }
      } else {
        this.visualRollPivot.rotation.x = THREE.MathUtils.damp(
          this.visualRollPivot.rotation.x,
          0,
          18,
          dt,
        );
        this.visualRollPivot.rotation.z = THREE.MathUtils.damp(
          this.visualRollPivot.rotation.z,
          0,
          18,
          dt,
        );
        this.visualRollPivot.position.y = THREE.MathUtils.damp(
          this.visualRollPivot.position.y,
          0,
          18,
          dt,
        );
        this.visualRollPivot.position.z = THREE.MathUtils.damp(
          this.visualRollPivot.position.z,
          0,
          18,
          dt,
        );
      }

      let turnBank = 0;
      if (this.isGrounded) {
        if (hasInput && !groundedAttackStop) {
          if (runHeld && this.crouching && this.actionLock === 'none') {
            this.crouching = false;
          }
          const maxSpeed = this.crouching ? 2.3 : runHeld ? 6.85 : 3.75;
          const currentHorizSpeed = Math.hypot(this.playerVx, this.playerVz);
          // Preserve katana dash-lunge momentum during run-mode slash/throw
          const targetSpeed =
            this.actionLock === 'slash' && currentHorizSpeed > maxSpeed
              ? Math.min(8.2, currentHorizSpeed)
              : maxSpeed;
          this.playerVx = THREE.MathUtils.damp(this.playerVx, worldMoveX * targetSpeed, 16, dt);
          this.playerVz = THREE.MathUtils.damp(this.playerVz, worldMoveZ * targetSpeed, 16, dt);

          const targetYaw = Math.atan2(worldMoveX, worldMoveZ);
          let diff = targetYaw - this.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerYaw += diff * Math.min(1, dt * 18);
          if (this.actionLock === 'none' && !this.crouching) {
            turnBank = THREE.MathUtils.clamp(-diff * (runHeld ? 0.22 : 0.11), -0.22, 0.22);
          }

          if (this.stanceTimer > 0) this.stanceTimer = 0;
        } else {
          this.playerVx = THREE.MathUtils.damp(this.playerVx, 0, 16, dt);
          this.playerVz = THREE.MathUtils.damp(this.playerVz, 0, 16, dt);
        }
      } else {
        // Keep airborne momentum through jumps, double jumps, and midair slash/throw clicks
        if (hasInput) {
          const baseAirMax = runHeld ? 6.85 : 3.9;
          const currentHorizSpeed = Math.hypot(this.playerVx, this.playerVz);
          const airSpeed = Math.max(baseAirMax, Math.min(6.9, currentHorizSpeed));
          this.playerVx = THREE.MathUtils.damp(this.playerVx, worldMoveX * airSpeed, 7.5, dt);
          this.playerVz = THREE.MathUtils.damp(this.playerVz, worldMoveZ * airSpeed, 7.5, dt);

          const targetYaw = Math.atan2(worldMoveX, worldMoveZ);
          let diff = targetYaw - this.playerYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerYaw += diff * Math.min(1, dt * 10);
        } else {
          // Gentle aerodynamic drag only — clicking in the air never halts horizontal motion
          this.playerVx = THREE.MathUtils.damp(this.playerVx, 0, 0.7, dt);
          this.playerVz = THREE.MathUtils.damp(this.playerVz, 0, 0.7, dt);
        }
      }

      if (this.somersaultTimer <= 0) {
        this.visualRollPivot.rotation.z = THREE.MathUtils.damp(
          this.visualRollPivot.rotation.z,
          turnBank,
          14,
          dt,
        );
      }

      if (this.stanceTimer > 0) {
        this.stanceTimer -= dt;
        if (this.stanceTimer <= 0 && this.actionLock === 'none') {
          this.pickLocomotionClip();
        }
      }

      if (this.actionLock === 'none' && this.isGrounded) {
        this.pickLocomotionClip();
      }
    }

    // Gravity
    if (!this.isGrounded) {
      this.playerVy -= 18 * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.isGrounded = true;
        this.jumpCount = 0;
        this.somersaultTimer = 0;
        this.visualRollPivot.rotation.set(0, 0, 0);
        this.visualRollPivot.position.set(0, 0, 0);
        this.particles.spawnSmokePuff(
          this.playerX,
          ROAD_SURFACE_Y + 0.06,
          this.playerZ,
          5,
          0xc8b898,
        );
        if (this.actionLock === 'jump' || this.actionLock === 'somersault') {
          this.actionLock = 'none';
          this.pickLocomotionClip();
        }
      }
    }

    this.playerX += this.playerVx * dt;
    this.playerZ += this.playerVz * dt;

    // Arena bounds & obstacle collisions
    this.playerX = THREE.MathUtils.clamp(this.playerX, -roadLimitX, roadLimitX);
    this.playerZ = THREE.MathUtils.clamp(this.playerZ, -20.0, 10.6);

    if (this.builtEnv) {
      const playerRadius = 0.48;
      for (const obs of this.builtEnv.obstacles) {
        const dx = this.playerX - obs.x;
        const dz = this.playerZ - obs.z;
        const dist = Math.hypot(dx, dz);
        const minDist = playerRadius + obs.radius;
        if (dist > 0.0001 && dist < minDist) {
          const push = minDist - dist;
          this.playerX += (dx / dist) * push;
          this.playerZ += (dz / dist) * push;
        }
      }
    }

    this.characterPivot.position.set(this.playerX, ROAD_SURFACE_Y + this.playerY, this.playerZ);
    this.characterPivot.rotation.y = this.playerYaw;
  }

  private computeCrosshairAim(): { point: THREE.Vector3; onTarget: boolean } {
    this.camera.getWorldDirection(_camDir);
    const ox = this.camera.position.x;
    const oy = this.camera.position.y;
    const oz = this.camera.position.z;

    let bestDist = 28;
    let onTarget = false;

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const cy =
        e.y +
        (e.type === EnemyType.Crane || e.type === EnemyType.Bat
          ? 1.3
          : e.type === EnemyType.Oni
            ? 1.5
            : 0.65);
      const ocx = e.x - ox;
      const ocy = cy - oy;
      const ocz = e.z - oz;
      const proj = ocx * _camDir.x + ocy * _camDir.y + ocz * _camDir.z;
      if (proj < 1.8 || proj > bestDist) continue;
      const r = e.radius + 0.35;
      const dSq = ocx * ocx + ocy * ocy + ocz * ocz - proj * proj;
      if (dSq <= r * r) {
        bestDist = proj;
        onTarget = true;
      }
    }

    if (!onTarget) {
      if (_camDir.y < -0.02) {
        const tGround = (ROAD_SURFACE_Y - oy) / _camDir.y;
        bestDist = tGround > 2.0 && tGround < 28 ? tGround : 18;
      } else {
        bestDist = 18;
      }
    }

    _aimTarget.copy(this.camera.position).addScaledVector(_camDir, bestDist);
    return { point: _aimTarget, onTarget };
  }

  private performShurikenThrow(): void {
    const inUkemi = this.actionLock === 'ukemi' && this.ukemiTimer > 0;
    const { worldMoveX, worldMoveZ, hasInput } = this.computeMoveVector();
    const inRunMode =
      this.isGrounded &&
      !this.crouching &&
      (this.runActive ||
        (this.keys.has('CapsLock') &&
          hasInput &&
          !this.runExhausted &&
          this.runStamina >= this.runMaxStamina));

    this.shurikenAmmo--;
    this.shurikenCooldown = 0.24;
    this.stanceTimer = 0;

    if (!inUkemi) {
      this.actionLock = 'throw';
      this.actionInRunMode = inRunMode;
      const throwClipName =
        this.crouching && this.isGrounded && this.actions.has('CrouchThrow')
          ? 'CrouchThrow'
          : inRunMode && this.actions.has('RunThrow')
            ? 'RunThrow'
            : 'Throw';
      this.crossfadeTo(throwClipName, true);
    }

    // Pure manual aim along exact center crosshair ray (zero auto-aim, parallax-compensated)
    const { point: aimPoint } = this.computeCrosshairAim();

    const forwardYawX = Math.sin(this.camYaw);
    const forwardYawZ = Math.cos(this.camYaw);

    const group = new THREE.Group();
    const bladeA = new THREE.Mesh(this.shurikenSharedGeo, this.shurikenSharedMat);
    bladeA.scale.set(1.6, 0.25, 0.45);
    const bladeB = new THREE.Mesh(this.shurikenSharedGeo, this.shurikenSharedMat);
    bladeB.scale.set(0.45, 0.25, 1.6);
    addInkOutline(bladeA, 1.15);
    addInkOutline(bladeB, 1.15);
    group.add(bladeA, bladeB);

    const handR = this.boneMap.get('HandR');
    if (handR) {
      handR.getWorldPosition(_handWorldPos);
      group.position.copy(_handWorldPos);
    } else {
      group.position.set(
        this.playerX + forwardYawX * 0.4,
        ROAD_SURFACE_Y +
          this.playerY +
          (inUkemi ? 0.62 : this.crouching && this.isGrounded ? 0.56 : 0.9),
        this.playerZ + forwardYawZ * 0.4,
      );
    }

    const aimVecX = aimPoint.x - group.position.x;
    const aimVecY = aimPoint.y - group.position.y;
    const aimVecZ = aimPoint.z - group.position.z;
    const aimLen = Math.max(0.01, Math.hypot(aimVecX, aimVecY, aimVecZ));
    const throwDirX = aimVecX / aimLen;
    const throwDirY = aimVecY / aimLen;
    const throwDirZ = aimVecZ / aimLen;

    if (!inUkemi) {
      if (hasInput && inRunMode) {
        this.playerYaw = Math.atan2(worldMoveX, worldMoveZ);
      } else {
        this.playerYaw = Math.atan2(throwDirX, throwDirZ);
      }
    }

    const speed = 26;
    this.scene.add(group);
    this.shurikens.push({
      mesh: group,
      x: group.position.x,
      y: group.position.y,
      z: group.position.z,
      vx: throwDirX * speed,
      vy: throwDirY * speed,
      vz: throwDirZ * speed,
      life: 1.4,
    });

    soundEngine.playShurikenThrow();
    this.emitHud();
  }

  private performKatanaSlash(): void {
    const { worldMoveX, worldMoveZ, hasInput } = this.computeMoveVector();
    const isAirSlash = !this.isGrounded;
    const isRunAttack =
      !isAirSlash &&
      (this.runActive ||
        (this.keys.has('CapsLock') &&
          hasInput &&
          !this.runExhausted &&
          this.runStamina >= this.runMaxStamina));

    this.slashCooldown = 0.24;
    this.slashResetTimer = 1.0;
    this.stanceTimer = 0;
    this.actionLock = 'slash';
    this.actionInRunMode = isRunAttack;

    if (isRunAttack) {
      this.crouching = false;
      this.runSlashComboStep = (this.runSlashComboStep % 2) + 1;
      this.slashComboStep = this.runSlashComboStep === 2 ? 3 : 2;
    } else {
      this.slashComboStep = (this.slashComboStep % 3) + 1;
    }

    const desiredClip = isAirSlash
      ? this.actions.has('AirSlash')
        ? 'AirSlash'
        : this.actions.has('Slash3')
          ? 'Slash3'
          : 'Slash'
      : isRunAttack
        ? this.runSlashComboStep === 2 && this.actions.has('RunSlash2')
          ? 'RunSlash2'
          : this.actions.has('RunSlash')
            ? 'RunSlash'
            : 'Slash2'
        : this.slashComboStep === 1
          ? 'Slash'
          : this.slashComboStep === 2 && this.actions.has('Slash2')
            ? 'Slash2'
            : this.slashComboStep === 3 && this.actions.has('Slash3')
              ? 'Slash3'
              : 'Slash';
    this.crossfadeTo(desiredClip, true);

    // 6-side directional targeting:
    // Horizontal 4 sides (Front, Back, Left, Right + diagonals) from movement input,
    // Vertical 2 sides (Up via upward pitch, Down via midair head-to-ground or downward pitch/crouch).
    this.playerYaw = hasInput ? Math.atan2(worldMoveX, worldMoveZ) : this.camYaw;
    const fx = Math.sin(this.playerYaw);
    const fz = Math.cos(this.playerYaw);

    const aimPitch =
      !isAirSlash && this.camPitch < -0.14
        ? THREE.MathUtils.clamp(-this.camPitch * 1.15, 0.22, 0.68)
        : !isAirSlash && (this.camPitch > 0.30 || this.crouching)
          ? -0.32
          : 0;

    // Forward step/lunge per strike along the chosen strike side (run attacks surge forward cleanly)
    const lungeImpulse = isAirSlash
      ? 1.1
      : isRunAttack
        ? this.runSlashComboStep === 2
          ? 2.8
          : 2.2
        : this.slashComboStep === 3
          ? 4.2
          : this.slashComboStep === 2
            ? 2.4
            : 1.8;
    this.playerVx += fx * lungeImpulse;
    this.playerVz += fz * lungeImpulse;
    if (isRunAttack) {
      const runSpd = Math.hypot(this.playerVx, this.playerVz);
      const minDashSpd = this.runSlashComboStep === 2 ? 7.6 : 7.2;
      if (runSpd < minDashSpd) {
        this.playerVx = fx * minDashSpd;
        this.playerVz = fz * minDashSpd;
      } else if (runSpd > 8.4) {
        const scale = 8.4 / runSpd;
        this.playerVx *= scale;
        this.playerVz *= scale;
      }
      this.particles.spawnSmokePuff(
        this.playerX,
        ROAD_SURFACE_Y + 0.06,
        this.playerZ,
        5,
        0xd8cab0,
      );
    } else if (isAirSlash) {
      const airSpeed = Math.hypot(this.playerVx, this.playerVz);
      if (airSpeed > 7.2) {
        const scale = 7.2 / airSpeed;
        this.playerVx *= scale;
        this.playerVz *= scale;
      }
    }

    // Head-to-ground vertical span & unified Air-Hit-style crisp concentric white stripes
    const headY = ROAD_SURFACE_Y + this.playerY + 1.44;
    const groundY = ROAD_SURFACE_Y + 0.06;
    const verticalSpan = Math.max(1.48, headY - groundY);
    const isVerticalCleave = !isRunAttack && (isAirSlash || this.slashComboStep === 3);
    const isRunWhirlwind = isRunAttack && this.runSlashComboStep === 2;

    const arcRoot = new THREE.Group();
    const rootForwardOffset = isRunWhirlwind ? 0.15 : isRunAttack ? 0.65 : isVerticalCleave ? 0.55 : 0.48;
    const rootCenterY = isVerticalCleave
      ? groundY + verticalSpan * 0.5
      : ROAD_SURFACE_Y +
        this.playerY +
        (isRunAttack ? 0.86 : this.slashComboStep === 2 ? 0.88 : 0.90) +
        (aimPitch > 0 ? 0.25 : aimPitch < 0 ? -0.18 : 0);

    arcRoot.position.set(
      this.playerX + fx * rootForwardOffset,
      rootCenterY,
      this.playerZ + fz * rootForwardOffset,
    );
    arcRoot.rotation.order = 'YXZ';
    arcRoot.rotation.set(isVerticalCleave ? 0 : -aimPitch, this.playerYaw, 0);

    const swingPlane = new THREE.Group();
    if (isRunWhirlwind) {
      // Nioh 3 Run Hit 2: low sweeping whirlwind spin
      swingPlane.rotation.set(0, 0, -0.14);
      this.particles.spawnShockRing(
        this.playerX,
        ROAD_SURFACE_Y + 0.07,
        this.playerZ,
        0xff6b35,
      );
    } else if (isRunAttack) {
      // Nioh 3 Run Hit 1: slanted gale dash draw-cut
      swingPlane.rotation.set(0, 0, -0.44);
    } else if (isVerticalCleave) {
      // Hit 3 & Air Hit: True vertical Up (+Y) to Down (-Y) cleave
      swingPlane.rotation.set(0, 0, Math.PI * 0.5);
      this.particles.spawnShockRing(
        this.playerX + fx * 1.3,
        ROAD_SURFACE_Y + 0.06,
        this.playerZ + fz * 1.3,
        0xffffff,
      );
    } else if (this.slashComboStep === 1) {
      // Hit 1: Level horizontal Left (+X) to Right (-X)
      swingPlane.rotation.set(0, 0, 0);
    } else {
      // Hit 2: Diagonal Right-Bottom (-X, -Y) to Left-Top (+X, +Y)
      swingPlane.rotation.set(0, 0, 0.72);
    }
    arcRoot.add(swingPlane);

    // Nioh-style layered katana blade edge + glowing Ki ribbon trail
    const isHeavyFinisher = isVerticalCleave || isRunWhirlwind;
    const outerR = isRunWhirlwind
      ? 2.28
      : isRunAttack
        ? 1.98
        : isVerticalCleave
          ? Math.max(1.52, verticalSpan * 0.56)
          : this.slashComboStep === 2
            ? 1.76
            : 1.70;
    const stripeSpecs = isRunWhirlwind
      ? [
          { inner: outerR * 0.85, outer: outerR, span: Math.PI * 1.48, lag: 0.0, color: 0xffffff, opacity: 1.0, additive: true },
          { inner: outerR * 0.62, outer: outerR * 0.82, span: Math.PI * 1.30, lag: 0.14, color: 0xffd166, opacity: 0.94, additive: true },
          { inner: outerR * 0.42, outer: outerR * 0.59, span: Math.PI * 1.12, lag: 0.28, color: 0xe63946, opacity: 0.84, additive: true },
        ]
      : isRunAttack
        ? [
            { inner: outerR * 0.87, outer: outerR, span: Math.PI * 0.96, lag: 0.0, color: 0xffffff, opacity: 1.0, additive: true },
            { inner: outerR * 0.65, outer: outerR * 0.84, span: Math.PI * 0.84, lag: 0.12, color: 0xffd166, opacity: 0.9, additive: true },
            { inner: outerR * 0.44, outer: outerR * 0.61, span: Math.PI * 0.68, lag: 0.24, color: 0xff6b35, opacity: 0.78, additive: true },
          ]
        : isHeavyFinisher
          ? [
              { inner: outerR * 0.86, outer: outerR, span: Math.PI * 0.78, lag: 0.0, color: 0xffffff, opacity: 1.0, additive: true },
              { inner: outerR * 0.64, outer: outerR * 0.84, span: Math.PI * 0.70, lag: 0.12, color: 0xffd166, opacity: 0.92, additive: true },
              { inner: outerR * 0.42, outer: outerR * 0.60, span: Math.PI * 0.56, lag: 0.24, color: 0xff6b35, opacity: 0.78, additive: true },
            ]
          : [
              { inner: outerR * 0.87, outer: outerR, span: Math.PI * 0.74, lag: 0.0, color: 0xffffff, opacity: 1.0, additive: true },
              { inner: outerR * 0.65, outer: outerR * 0.84, span: Math.PI * 0.64, lag: 0.13, color: 0xdbeeff, opacity: 0.88, additive: true },
              { inner: outerR * 0.44, outer: outerR * 0.61, span: Math.PI * 0.52, lag: 0.26, color: 0xf6c967, opacity: 0.72, additive: true },
            ];

    // Sweep directions:
    // Run Hit 2: Full 360° whirlwind sweep
    // Run Hit 1: Wide diagonal dash draw-cut
    // Hit 1: +1.36 (Left, +X) -> -1.36 (Right, -X)
    // Hit 2: -1.36 (Right-Bottom, -X/-Y) -> +1.36 (Left-Top, +X/+Y)
    // Hit 3 & Air: +1.42 (Up, +Y) -> -1.36 (Down, -Y)
    const baseStart = isRunWhirlwind
      ? -Math.PI * 0.85
      : isRunAttack
        ? 1.56
        : isVerticalCleave
          ? 1.42
          : this.slashComboStep === 2
            ? -1.36
            : 1.36;
    const baseEnd = isRunWhirlwind
      ? Math.PI * 1.25
      : isRunAttack
        ? -1.56
        : isVerticalCleave
          ? -1.36
          : this.slashComboStep === 2
            ? 1.36
            : -1.36;
    const sweepSign = Math.sign(baseEnd - baseStart);

    const stripes: SlashStripe[] = [];
    for (const spec of stripeSpecs) {
      const stripeGeo = new THREE.RingGeometry(
        spec.inner,
        spec.outer,
        24,
        1,
        -spec.span * 0.5,
        spec.span,
      );
      stripeGeo.rotateX(-Math.PI / 2);
      stripeGeo.rotateY(-Math.PI / 2);
      const stripeMat = new THREE.MeshBasicMaterial({
        color: spec.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: spec.opacity,
        blending: spec.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: false,
      });
      const stripeMesh = new THREE.Mesh(stripeGeo, stripeMat);
      const startSweep = baseStart - sweepSign * spec.lag * 0.72;
      const endSweep = baseEnd - sweepSign * spec.lag * 0.32;
      stripeMesh.rotation.y = startSweep;
      swingPlane.add(stripeMesh);
      stripes.push({
        mesh: stripeMesh,
        startSweep,
        endSweep,
        startScale: 0.94,
        endScale: isHeavyFinisher || isRunAttack ? 1.14 : 1.07,
        baseOpacity: spec.opacity,
      });
    }

    this.scene.add(arcRoot);
    this.slashArcs.push({
      root: arcRoot,
      stripes,
      life: 0,
      maxLife: isRunWhirlwind ? 0.28 : isRunAttack ? 0.24 : isAirSlash ? 0.24 : this.slashComboStep === 3 ? 0.28 : 0.22,
    });

    soundEngine.playKatanaSlash(isAirSlash || isRunWhirlwind ? 3 : isRunAttack ? 2 : this.slashComboStep);

    const roadLimitX = this.stage.hasBridge ? 3.35 : 4.25;
    const rx = -fz;
    const rz = fx;
    const hitMinY = isVerticalCleave || aimPitch < 0 ? ROAD_SURFACE_Y - 0.5 : ROAD_SURFACE_Y + this.playerY - 0.85;
    const hitMaxY = isVerticalCleave
      ? headY + 0.65
      : aimPitch > 0
        ? ROAD_SURFACE_Y + this.playerY + 3.4
        : ROAD_SURFACE_Y + this.playerY + (this.slashComboStep === 2 || isRunAttack ? 2.45 : 1.95);

    const flashTilt = isRunWhirlwind
      ? -0.14
      : isRunAttack
        ? -0.44
        : isVerticalCleave
          ? Math.PI * 0.5
          : this.slashComboStep === 2
            ? -0.68
            : 0.08;
    let hitAny = false;
    let hitHeavyOrCrit = false;

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - this.playerX;
      const dz = enemy.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      const forwardProj = dx * fx + dz * fz;
      const lateralDist = Math.abs(dx * rx + dz * rz);
      const inVerticalBand = enemy.y >= hitMinY && enemy.y <= hitMaxY;

      let inProjection = false;
      if (isRunWhirlwind) {
        // Run Hit 2: Full 360-degree whirlwind spin around dashing shinobi
        inProjection = dist <= 3.25 + enemy.radius && inVerticalBand;
      } else if (isRunAttack) {
        // Run Hit 1: Wide forward-sweeping Gale Dash corridor
        const dot = dist > 0.01 ? forwardProj / dist : 1;
        inProjection = dist <= 3.45 + enemy.radius && dot >= -0.25 && inVerticalBand;
      } else if (isAirSlash) {
        // Air Slash covers the full vertical column from ground up to the ninja's head height
        inProjection =
          forwardProj >= -0.45 &&
          forwardProj <= 3.55 + enemy.radius &&
          lateralDist <= 1.45 + enemy.radius &&
          inVerticalBand;
      } else if (this.slashComboStep === 1) {
        // Hit 1: Wide horizontal sweep along chosen side
        const dot = dist > 0.01 ? forwardProj / dist : 1;
        inProjection = dist <= 2.75 + enemy.radius && dot >= -0.2 && inVerticalBand;
      } else if (this.slashComboStep === 2) {
        // Hit 2: Rising right-bottom to left-top diagonal arc along chosen side
        const dot = dist > 0.01 ? forwardProj / dist : 1;
        inProjection = dist <= 3.0 + enemy.radius && dot >= 0.0 && inVerticalBand;
      } else {
        // Hit 3: Vertical up-to-down cleave corridor along chosen side
        inProjection =
          forwardProj >= -0.35 &&
          forwardProj <= 3.85 + enemy.radius &&
          lateralDist <= 1.35 + enemy.radius &&
          inVerticalBand;
      }

      if (inProjection) {
        hitAny = true;
        const inSmoke =
          this.smokeActiveTimer > 0 &&
          Math.hypot(enemy.x - this.smokeOriginX, enemy.z - this.smokeOriginZ) <= 5.5;
        const wasStaggered = enemy.stunTimer > 0 || inSmoke;
        if (isHeavyFinisher || isRunAttack || wasStaggered) hitHeavyOrCrit = true;

        const damage = isHeavyFinisher ? 2 : 1;
        const knock = isRunWhirlwind
          ? 2.6
          : isRunAttack
            ? 1.7
            : isAirSlash
              ? 2.0
              : this.slashComboStep === 3
                ? 2.8
                : this.slashComboStep === 2
                  ? 1.25
                  : 0.78;
        const hitY = enemy.y + (enemy.type === EnemyType.Oni ? 1.35 : 0.78);
        const hitX = enemy.x - fx * enemy.radius * 0.35;
        const hitZ = enemy.z - fz * enemy.radius * 0.35;

        this.particles.spawnSwordSparks(
          hitX,
          hitY,
          hitZ,
          fx,
          fz,
          isHeavyFinisher || isRunAttack || wasStaggered ? 20 : 12,
          isHeavyFinisher || isRunAttack,
          wasStaggered,
        );
        this.particles.spawnSlashFlashCut(
          hitX,
          hitY,
          hitZ,
          flashTilt,
          this.playerYaw,
          isHeavyFinisher || isRunAttack,
          wasStaggered,
        );

        if (isHeavyFinisher || isRunAttack || wasStaggered) {
          this.particles.spawnShockRing(
            enemy.x,
            ROAD_SURFACE_Y + 0.08,
            enemy.z,
            wasStaggered ? 0xff6b35 : 0xffd166,
          );
        }

        const knockDirX = isRunWhirlwind && dist > 0.05 ? dx / dist : fx;
        const knockDirZ = isRunWhirlwind && dist > 0.05 ? dz / dist : fz;
        enemy.x = THREE.MathUtils.clamp(enemy.x + knockDirX * knock * 0.65, -roadLimitX, roadLimitX);
        enemy.z = THREE.MathUtils.clamp(enemy.z + knockDirZ * knock, -23.5, 10.6);

        this.damageEnemy(enemy, damage, 'katana', wasStaggered, isHeavyFinisher);
        if (!enemy.alive) hitHeavyOrCrit = true;

        // Hit 3, Run Whirlwind, & Air cleave stagger surviving enemies for follow-ups
        if (isHeavyFinisher && enemy.alive) {
          enemy.stunTimer = Math.max(enemy.stunTimer, 2.0);
        }
      }
    }

    if (hitAny) {
      this.hitStopTimer = hitHeavyOrCrit ? 0.068 : 0.042;
      this.cameraShake = hitHeavyOrCrit ? 0.24 : 0.14;
      this.cameraZoomKick = hitHeavyOrCrit ? 0.32 : 0.18;
    }
    this.emitHud();
  }

  private performUkemyUnfold(candidate: ActiveEnemy): void {
    this.unfoldCooldown = 0.45;
    this.playerInvuln = Math.max(this.playerInvuln, 0.45);
    this.crouching = false;
    this.stanceTimer = 0;
    this.actionLock = 'throw';
    this.actionInRunMode = false;
    this.crossfadeTo('Throw', true);
    this.playerYaw = Math.atan2(candidate.x - this.playerX, candidate.z - this.playerZ);

    if (candidate.type === EnemyType.Oni && candidate.hp > 4) {
      candidate.hp -= 4;
      candidate.hitFlash = 0.28;
      candidate.stunTimer = 0;
      candidate.z -= 1.6;
      this.particles.spawnUnfoldBlossom(candidate.x, 1.5, candidate.z);
      this.addScore(250, PlayStyle.Ghost, candidate.x, 2.5, candidate.z, 'Ukemy Seam!');
      soundEngine.playUnfoldChime();
      this.cameraShake = 0.18;
      if (candidate.hp <= 0) {
        this.defeatEnemy(candidate, PlayStyle.Ghost, true);
      }
      return;
    }

    this.shurikenAmmo = Math.min(this.maxShurikenAmmo, this.shurikenAmmo + 2);
    this.defeatEnemy(candidate, PlayStyle.Ghost, true);
  }

  private performSmokeWard(): void {
    this.smokeCooldown = this.smokeMaxCooldown;
    this.smokeActiveTimer = 5.5;
    this.smokeEmitTimer = 0.08;
    this.smokeOriginX = this.playerX;
    this.smokeOriginZ = this.playerZ;
    this.particles.spawnSmokePuff(this.playerX, ROAD_SURFACE_Y + 0.2, this.playerZ, 20, 0x2a2623);
    this.particles.spawnSmokeZoneWisps(
      this.smokeOriginX,
      ROAD_SURFACE_Y + 0.08,
      this.smokeOriginZ,
      5.0,
      18,
    );
    soundEngine.playSmokeWard();

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (Math.hypot(enemy.x - this.smokeOriginX, enemy.z - this.smokeOriginZ) <= 5.5) {
        enemy.stunTimer = Math.max(enemy.stunTimer, 4.0);
      }
    }
  }

  private findUnfoldCandidate(): ActiveEnemy | null {
    let best: ActiveEnemy | null = null;
    let bestDist = 3.1;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - this.playerX, e.z - this.playerZ);
      if (d < bestDist + e.radius * 0.5) {
        const inSmoke =
          this.smokeActiveTimer > 0 &&
          Math.hypot(e.x - this.smokeOriginX, e.z - this.smokeOriginZ) <= 5.5;
        const isFlank = this.playerZ < e.z + 0.6;
        if (e.stunTimer > 0 || inSmoke || isFlank || e.hp < e.maxHp) {
          bestDist = d;
          best = e;
        }
      }
    }
    return best;
  }

  private updateWaves(dt: number): void {
    if (this.waveSpawnQueue.length > 0) {
      this.waveSpawnTimer -= dt;
      if (this.waveSpawnTimer <= 0) {
        const next = this.waveSpawnQueue.shift()!;
        this.spawnEnemy(next);
        this.waveSpawnTimer = next.delay;
      }
      return;
    }

    const aliveCount = this.enemies.filter((e) => e.alive).length;
    if (aliveCount === 0) {
      if (this.waveIndex + 1 < this.stage.waves.length) {
        if (this.waveTransitionTimer <= 0) {
          this.waveTransitionTimer = 1.8;
          soundEngine.playWaveCleared(this.waveIndex);
          if (this.shrineHp === this.stage.shrineMaxHp) {
            this.addScore(
              250,
              PlayStyle.Ghost,
              this.playerX,
              1.6,
              this.playerZ,
              'Perfect Wave',
            );
          }
        } else {
          this.waveTransitionTimer -= dt;
          if (this.waveTransitionTimer <= 0) {
            this.beginWave(this.waveIndex + 1);
          }
        }
      } else {
        this.beginStageEnd(true, 'All enemies defeated — the sacred Torii stands defended!');
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        this.scene.remove(e.visual.root);
        disposeObjectTree(e.visual.root);
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt);
        e.visual.paperMat.emissive.setHex(0xc9402b);
        e.visual.paperMat.emissiveIntensity = e.hitFlash * 2.5;
      } else {
        e.visual.paperMat.emissive.setHex(0x000000);
        e.visual.paperMat.emissiveIntensity = 0;
      }

      const inSmoke =
        this.smokeActiveTimer > 0 &&
        Math.hypot(e.x - this.smokeOriginX, e.z - this.smokeOriginZ) <= 5.5;
      if (inSmoke) {
        e.stunTimer = Math.max(e.stunTimer, 0.5);
      }
      const slowFactor = inSmoke ? 0.28 : e.stunTimer > 0 ? 0.45 : 1.0;

      if (e.type === EnemyType.Koi) {
        const targetX = THREE.MathUtils.clamp(e.x * 0.45, -2.8, 2.8);
        e.x = THREE.MathUtils.damp(e.x, targetX, 1.5, dt);
        const roadHalf = this.stage.hasBridge ? 3.4 : 4.2;
        const targetY = Math.abs(e.x) <= roadHalf ? ROAD_SURFACE_Y : 0.04;
        e.y = THREE.MathUtils.damp(e.y, targetY, 6, dt);
        e.z += e.speed * slowFactor * dt;
      } else if (e.type === EnemyType.Crane || e.type === EnemyType.Bat) {
        e.x += Math.sin(this.simTime * 2.1 + e.lanePhase) * 1.4 * slowFactor * dt;
        e.x = THREE.MathUtils.clamp(e.x, -4.1, 4.1);
        e.z += e.speed * slowFactor * dt;
      } else if (e.type === EnemyType.Oni) {
        const dx = this.playerX - e.x;
        e.x += THREE.MathUtils.clamp(dx, -1, 1) * 0.75 * slowFactor * dt;
        e.z += e.speed * slowFactor * dt;
      } else {
        const distPlayer = Math.hypot(this.playerX - e.x, this.playerZ - e.z);
        if (distPlayer < 4.5 && e.z < this.playerZ) {
          const dx = (this.playerX - e.x) / Math.max(0.1, distPlayer);
          e.x += dx * e.speed * 0.55 * slowFactor * dt;
        }
        e.z += e.speed * slowFactor * dt;
      }

      e.visual.root.position.set(e.x, e.y, e.z);
      e.visual.root.rotation.y = 0;
      e.visual.animate(dt, this.simTime + e.lanePhase, e.stunTimer > 0 || inSmoke, e.hp / e.maxHp);

      if (e.attackCooldown > 0) e.attackCooldown -= dt;
      const distToPlayer = Math.hypot(e.x - this.playerX, e.z - this.playerZ);
      const isHighAerial = e.type === EnemyType.Crane || e.type === EnemyType.Bat;
      const duckedUnderAerial = isHighAerial && this.crouching && this.isGrounded;
      if (
        distToPlayer < e.radius + 0.52 &&
        this.playerY < 1.35 &&
        !duckedUnderAerial &&
        this.playerInvuln <= 0 &&
        e.stunTimer <= 0 &&
        e.attackCooldown <= 0
      ) {
        e.attackCooldown = 1.25;
        this.damagePlayer(1, e.x, e.z);
      }

      if (e.z >= 10.9) {
        const dmg = e.type === EnemyType.Oni ? 2 : 1;
        this.shrineHp = Math.max(0, this.shrineHp - dmg);
        this.score.shrineDamageTaken += dmg;
        this.score.total = Math.max(0, this.score.total - 150);
        this.score.combo = 0;

        this.particles.spawnShockRing(e.x, ROAD_SURFACE_Y + 0.05, 11.0, ORIGAMI_RED);
        this.particles.spawnOrigamiBurst(e.x, 1.0, 11.0, 12, true);
        this.cameraShake = 0.25;
        soundEngine.playTaikoHit(true);
        this.emitCallout('Shrine Breached', '-150', 'Alert', e.x, 1.5, 11.0);

        e.alive = false;

        if (this.shrineHp <= 0) {
          this.playerHp = 0;
          this.playerInvuln = 0;
          this.playerHurtFlash = 0.55;
          this.particles.spawnOrigamiBurst(this.playerX, 0.9, this.playerZ, 12, true);
          this.beginStageEnd(false, 'Torii energy depleted.', 'back');
          return;
        }
      }
    }
  }

  private damagePlayer(amount: number, fromX: number, fromZ: number): void {
    this.playerHp = Math.max(0, this.playerHp - amount);
    this.playerInvuln = 1.1;
    this.playerHurtFlash = 0.45;
    this.score.playerHitsTaken += 1;
    this.score.combo = 0;
    this.cameraShake = 0.22;

    const dx = this.playerX - fromX;
    const dz = this.playerZ - fromZ;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    this.playerVx = (dx / len) * 6.5;
    this.playerVz = (dz / len) * 6.5;

    this.particles.spawnOrigamiBurst(this.playerX, 0.9, this.playerZ, 8, true);
    soundEngine.playPaperHit('player');
    soundEngine.playTaikoHit(false);

    if (this.playerHp <= 0) {
      this.beginStageEnd(false, 'The shinobi fell defending the folded road.', 'facedown');
    }
  }

  private updateShurikens(dt: number): void {
    for (let i = this.shurikens.length - 1; i >= 0; i--) {
      const s = this.shurikens[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      s.mesh.rotation.y += dt * 24;

      let hit = false;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const enemyCenterY =
          e.y +
          (e.type === EnemyType.Crane || e.type === EnemyType.Bat
            ? 1.3
            : e.type === EnemyType.Oni
              ? 1.5
              : 0.65);
        const dXZ = Math.hypot(e.x - s.x, e.z - s.z);
        const dY = Math.abs(enemyCenterY - s.y);
        if (dXZ <= e.radius + 0.35 && dY <= 1.25) {
          hit = true;
          e.stunTimer = Math.max(e.stunTimer, 3.2);
          e.z -= 0.45;
          this.damageEnemy(e, 1, 'shuriken');
          break;
        }
      }

      if (hit || s.life <= 0 || Math.abs(s.x) > 15 || s.z < -28 || s.z > 15) {
        this.scene.remove(s.mesh);
        this.shurikens.splice(i, 1);
      }
    }
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    damage: number,
    source: 'shuriken' | 'katana' | 'tackle',
    wasStaggered = false,
    heavy = false,
  ): void {
    enemy.hp -= damage;
    enemy.hitFlash = source === 'katana' ? 0.24 : 0.2;
    const burstY = enemy.type === EnemyType.Oni ? 1.5 : 0.9;
    this.particles.spawnOrigamiBurst(enemy.x, burstY, enemy.z, 10, source === 'katana');
    soundEngine.playPaperHit(source, heavy, wasStaggered);

    if (enemy.hp <= 0) {
      const style =
        source === 'shuriken'
          ? PlayStyle.Ghost
          : source === 'tackle' || wasStaggered
            ? PlayStyle.Shadow
            : PlayStyle.Blade;
      this.defeatEnemy(enemy, style, false);
    } else if (source === 'shuriken' && (enemy.type === EnemyType.Crane || enemy.type === EnemyType.Bat)) {
      this.addScore(40, PlayStyle.Ghost, enemy.x, 1.8, enemy.z, 'Pinned!');
    } else if (source === 'tackle') {
      this.addScore(35, PlayStyle.Shadow, enemy.x, 1.7, enemy.z, 'Tackle!');
    } else if (source === 'katana') {
      const hitStyle = wasStaggered ? PlayStyle.Shadow : PlayStyle.Blade;
      const hitLabel = this.slashComboStep === 3 ? 'Cleave!' : 'Slash!';
      this.addScore(15, hitStyle, enemy.x, 1.6, enemy.z, hitLabel);
    }
  }

  private defeatEnemy(
    enemy: ActiveEnemy,
    style: PlayStyle,
    isUnfoldTakedown: boolean,
  ): void {
    enemy.alive = false;
    const isBoss = enemy.type === EnemyType.Oni;

    if (isUnfoldTakedown) {
      this.score.unfolds += 1;
      this.particles.spawnUnfoldBlossom(enemy.x, 1.0, enemy.z);
      soundEngine.playUnfoldChime();
      const pts = isBoss ? 500 : 200;
      this.addScore(pts, PlayStyle.Ghost, enemy.x, 1.5, enemy.z, 'Ukemy', true);
    } else if (style === PlayStyle.Ghost) {
      this.score.shurikenPins += 1;
      this.particles.spawnOrigamiBurst(enemy.x, 1.1, enemy.z, 16, false);
      soundEngine.playEnemyDefeat(isBoss);
      const pts = isBoss ? 350 : 100;
      this.addScore(pts, PlayStyle.Ghost, enemy.x, 1.4, enemy.z, 'Shuriken Pin');
    } else if (style === PlayStyle.Shadow) {
      this.score.cuts += 1;
      this.particles.spawnOrigamiBurst(enemy.x, 1.0, enemy.z, 16, true);
      soundEngine.playEnemyDefeat(isBoss);
      const pts = isBoss ? 300 : 75;
      this.addScore(pts, PlayStyle.Shadow, enemy.x, 1.4, enemy.z, 'Shadow Cut');
    } else {
      this.score.cuts += 1;
      this.particles.spawnOrigamiBurst(enemy.x, 1.0, enemy.z, 16, true);
      soundEngine.playEnemyDefeat(isBoss);
      const pts = isBoss ? 250 : 50;
      this.addScore(pts, PlayStyle.Blade, enemy.x, 1.4, enemy.z, 'Blade Cut');
    }
  }

  private addScore(
    basePoints: number,
    style: PlayStyle,
    worldX: number,
    worldY: number,
    worldZ: number,
    label: string,
    suppressCallout = false,
  ): void {
    this.score.combo += 1;
    this.score.maxCombo = Math.max(this.score.maxCombo, this.score.combo);
    this.comboResetTimer = 3.5;

    const mult = 1 + Math.min(4, Math.floor((this.score.combo - 1) / 3)) * 0.25;
    const pts = Math.round(basePoints * mult);

    this.score.total += pts;
    if (style === PlayStyle.Ghost) this.score.ghostPoints += pts;
    else if (style === PlayStyle.Shadow) this.score.shadowPoints += pts;
    else this.score.bladePoints += pts;

    if (!suppressCallout) {
      this.emitCallout(
        `${label} +${pts}`,
        `${style}${mult > 1 ? ` ×${mult.toFixed(2)}` : ''}`,
        style,
        worldX,
        worldY,
        worldZ,
      );
    }
  }

  private emitCallout(
    text: string,
    subtext: string | undefined,
    style: PlayStyle | 'Alert',
    wx: number,
    wy: number,
    wz: number,
  ): void {
    _projVec.set(wx, wy, wz).project(this.camera);
    const xPercent = THREE.MathUtils.clamp((_projVec.x * 0.5 + 0.5) * 100, 12, 88);
    const yPercent = THREE.MathUtils.clamp((-_projVec.y * 0.5 + 0.5) * 100, 14, 82);
    this.callbacks.onCallout({
      id: this.nextEntityId++,
      text,
      subtext,
      style,
      xPercent,
      yPercent,
    });
  }

  private updateSlashArcs(dt: number): void {
    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      const a = this.slashArcs[i];
      a.life += dt;
      if (a.life >= a.maxLife) {
        this.scene.remove(a.root);
        for (const stripe of a.stripes) {
          stripe.mesh.geometry.dispose();
          (stripe.mesh.material as THREE.Material).dispose();
        }
        this.slashArcs.splice(i, 1);
        continue;
      }
      const t = a.life / a.maxLife;
      const easeOut = 1 - Math.pow(1 - t, 3.0);
      const fade = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84;
      for (const stripe of a.stripes) {
        stripe.mesh.rotation.y = THREE.MathUtils.lerp(
          stripe.startSweep,
          stripe.endSweep,
          easeOut,
        );
        stripe.mesh.scale.setScalar(
          THREE.MathUtils.lerp(stripe.startScale, stripe.endScale, easeOut),
        );
        (stripe.mesh.material as THREE.MeshBasicMaterial).opacity =
          stripe.baseOpacity * Math.max(0, fade);
      }
    }
  }

  private beginStageEnd(
    victory: boolean,
    reason: string,
    deathPose: 'facedown' | 'back' = 'facedown',
  ): void {
    if (this.stageFinished || this.pendingEnd) return;
    this.stageFinished = true;
    this.pendingEnd = { victory, reason, timer: 3.0, deathPose };

    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.draggingOrbit = false;
    this.orbitPointerId = null;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.playerY = 0;
    this.isGrounded = true;
    this.crouching = false;
    this.jumpCount = 0;
    this.somersaultTimer = 0;
    this.visualRollPivot.rotation.set(0, 0, 0);
    this.visualRollPivot.position.set(0, 0, 0);
    this.waveBannerText = null;
    this.waveBannerTimer = 0;

    if (victory) {
      this.actionLock = 'victory';
      // Face -Z toward camera so front of standing shinobi is clearly visible with Torii behind
      this.playerYaw = Math.PI;
      this.characterPivot.position.set(this.playerX, ROAD_SURFACE_Y, this.playerZ);
      this.characterPivot.rotation.y = this.playerYaw;
      if (this.hasNativeVictoryClip) {
        this.crossfadeTo('Victory', true);
      } else if (this.actions.has('Stance')) {
        this.crossfadeTo('Stance', true);
      } else {
        this.crossfadeTo('Idle', true);
      }
      this.particles.spawnUnfoldBlossom(this.playerX, ROAD_SURFACE_Y + 1.15, this.playerZ);
      soundEngine.playStageClear();
    } else {
      this.actionLock = 'death';
      this.characterPivot.position.set(this.playerX, ROAD_SURFACE_Y, this.playerZ);
      this.characterPivot.rotation.y = this.playerYaw;
      if (deathPose === 'back') {
        if (this.hasNativeDeathBackClip) {
          this.crossfadeTo('DeathBack', true);
        } else {
          this.crossfadeTo('Idle', true);
        }
      } else if (this.hasNativeDeathClip) {
        this.crossfadeTo('Death', true);
      } else {
        this.crossfadeTo('Idle', true);
      }
      this.particles.spawnOrigamiBurst(this.playerX, ROAD_SURFACE_Y + 0.55, this.playerZ, 16, true);
      this.particles.spawnSmokePuff(this.playerX, ROAD_SURFACE_Y + 0.1, this.playerZ, 10, 0xc8b898);
      soundEngine.playTaikoHit(true);
    }

    this.emitHud();
  }

  private finalizeStageEnd(victory: boolean, reason: string): void {
    this.running = false;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    const bonuses: Array<{ label: string; points: number }> = [];
    const zeroCuts = this.score.cuts === 0;
    const unbrokenShrine = this.score.shrineDamageTaken === 0;

    if (victory) {
      if (zeroCuts && unbrokenShrine) {
        bonuses.push({ label: 'Perfect Ghost (Unbroken & Bloodless)', points: 1500 });
      } else {
        if (zeroCuts) bonuses.push({ label: 'Bloodless (Zero Cuts)', points: 800 });
        if (unbrokenShrine) bonuses.push({ label: 'Unbroken Shrine', points: 600 });
      }
      if (this.elapsedSeconds < this.stage.parTimeSeconds) {
        const saved = Math.round(
          ((this.stage.parTimeSeconds - this.elapsedSeconds) / this.stage.parTimeSeconds) * 400,
        );
        if (saved > 20) bonuses.push({ label: 'Swift Defense (Par Time)', points: saved });
      }
      for (const b of bonuses) {
        this.score.total += b.points;
        if (b.label.includes('Ghost') || b.label.includes('Bloodless')) {
          this.score.ghostPoints += b.points;
        }
      }
    }

    const { ghostPoints, shadowPoints, bladePoints } = this.score;
    let rank = RankTitle.Blade;
    if (victory && zeroCuts && unbrokenShrine && this.score.total > 0) {
      rank = RankTitle.UnseenFold;
    } else if (
      ghostPoints > 0 &&
      ghostPoints >= shadowPoints &&
      ghostPoints >= bladePoints
    ) {
      rank = RankTitle.Ghost;
    } else if (shadowPoints > 0 && shadowPoints >= bladePoints) {
      rank = RankTitle.Shadow;
    } else {
      rank = RankTitle.Blade;
    }

    this.emitHud();
    this.callbacks.onStageEnd({
      stageId: this.stage.id,
      stageName: this.stage.name,
      victory,
      reason,
      rank,
      elapsedSeconds: this.elapsedSeconds,
      bonuses,
      score: { ...this.score },
      isNewBest: false,
    });
  }

  private renderFrame(dt: number): void {
    if (this.pendingEnd) {
      if (this.pendingEnd.victory) {
        // Front hero framing of victorious shinobi with sacred Torii behind
        _camDesired.set(
          this.playerX + 0.55,
          ROAD_SURFACE_Y + 1.12,
          this.playerZ - 3.05,
        );
        _lookDesired.set(this.playerX, ROAD_SURFACE_Y + 0.72, this.playerZ);
      } else {
        // Low close-up framing of fallen shinobi lying on the ground
        _camDesired.set(
          this.playerX + 1.55,
          ROAD_SURFACE_Y + 1.45,
          this.playerZ + 1.95,
        );
        _lookDesired.set(this.playerX, ROAD_SURFACE_Y + 0.16, this.playerZ);
      }
      this.smoothedCamPos.x = THREE.MathUtils.damp(this.smoothedCamPos.x, _camDesired.x, 4.5, dt);
      this.smoothedCamPos.y = THREE.MathUtils.damp(this.smoothedCamPos.y, _camDesired.y, 4.5, dt);
      this.smoothedCamPos.z = THREE.MathUtils.damp(this.smoothedCamPos.z, _camDesired.z, 4.5, dt);
      this.smoothedLookAt.x = THREE.MathUtils.damp(this.smoothedLookAt.x, _lookDesired.x, 5.5, dt);
      this.smoothedLookAt.y = THREE.MathUtils.damp(this.smoothedLookAt.y, _lookDesired.y, 5.5, dt);
      this.smoothedLookAt.z = THREE.MathUtils.damp(this.smoothedLookAt.z, _lookDesired.z, 5.5, dt);

      this.camera.position.copy(this.smoothedCamPos);
      this.camera.lookAt(this.smoothedLookAt);
    } else if (this.running) {
      // Third-person camera 2.6 m behind and 0.6 m right of the character
      const cosPitch = Math.cos(this.camPitch);
      const sinPitch = Math.sin(this.camPitch);
      const sinYaw = Math.sin(this.camYaw);
      const cosYaw = Math.cos(this.camYaw);
      this.crouchCamOffset = THREE.MathUtils.damp(
        this.crouchCamOffset,
        this.crouching && this.isGrounded ? -0.28 : 0,
        12,
        dt,
      );

      const desiredCamX = this.playerX - sinYaw * 2.6 * cosPitch - cosYaw * 0.6;
      const desiredCamY =
        ROAD_SURFACE_Y + this.playerY + 1.15 + this.crouchCamOffset + sinPitch * 2.6;
      const desiredCamZ = this.playerZ - cosYaw * 2.6 * cosPitch + sinYaw * 0.6;

      _camDesired.set(desiredCamX, Math.max(ROAD_SURFACE_Y + 0.45, desiredCamY), desiredCamZ);
      this.smoothedCamPos.x = THREE.MathUtils.damp(this.smoothedCamPos.x, _camDesired.x, 12, dt);
      this.smoothedCamPos.y = THREE.MathUtils.damp(this.smoothedCamPos.y, _camDesired.y, 12, dt);
      this.smoothedCamPos.z = THREE.MathUtils.damp(this.smoothedCamPos.z, _camDesired.z, 12, dt);

      _lookDesired.set(
        this.playerX - cosYaw * 0.35 + sinYaw * 1.6,
        ROAD_SURFACE_Y + this.playerY + 0.95 + this.crouchCamOffset,
        this.playerZ + sinYaw * 0.35 + cosYaw * 1.6,
      );
      this.smoothedLookAt.x = THREE.MathUtils.damp(this.smoothedLookAt.x, _lookDesired.x, 14, dt);
      this.smoothedLookAt.y = THREE.MathUtils.damp(this.smoothedLookAt.y, _lookDesired.y, 14, dt);
      this.smoothedLookAt.z = THREE.MathUtils.damp(this.smoothedLookAt.z, _lookDesired.z, 14, dt);

      if (this.cameraShake > 0) {
        this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      }
      this.cameraZoomKick = THREE.MathUtils.damp(this.cameraZoomKick, 0, 14, dt);
      const shakeX = (Math.random() - 0.5) * this.cameraShake;
      const shakeY = (Math.random() - 0.5) * this.cameraShake;

      this.camera.position.set(
        this.smoothedCamPos.x + sinYaw * this.cameraZoomKick + shakeX,
        this.smoothedCamPos.y + shakeY,
        this.smoothedCamPos.z + cosYaw * this.cameraZoomKick,
      );
      this.camera.lookAt(this.smoothedLookAt);
    } else {
      const orbit = Math.sin(this.simTime * 0.28) * 2.0;
      this.camera.position.set(2.2 + orbit, 3.2, 10.6);
      this.camera.lookAt(0, 1.25, -2.5);
    }

    this.renderer.render(this.scene, this.camera);
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.alive && e.type === EnemyType.Oni);
    const wave = this.stage.waves[this.waveIndex];
    const aliveEnemies = this.enemies.filter((e) => e.alive);
    const remaining = this.waveSpawnQueue.length + aliveEnemies.length;

    const fwdX = Math.sin(this.camYaw);
    const fwdZ = Math.cos(this.camYaw);
    const rightX = -Math.cos(this.camYaw);
    const rightZ = Math.sin(this.camYaw);

    const threats: ThreatIndicator[] = aliveEnemies
      .map((e) => {
        const dx = e.x - this.playerX;
        const dz = e.z - this.playerZ;
        const dist = Math.hypot(dx, dz);
        const fwdDot = dx * fwdX + dz * fwdZ;
        const rightDot = dx * rightX + dz * rightZ;
        return {
          id: e.id,
          angle: Math.atan2(rightDot, fwdDot),
          dist,
          isBoss: e.type === EnemyType.Oni,
          nearShrine: e.z >= 4.0,
        };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5);

    this.callbacks.onHudUpdate({
      stageId: this.stage.id,
      stageName: this.stage.name,
      stageGoal: this.stage.goal,
      waveIndex: this.waveIndex,
      totalWaves: this.stage.waves.length,
      waveTitle: wave ? wave.title : '',
      waveBanner: this.waveBannerText,
      enemiesRemaining: remaining,
      threats,
      shrineHp: this.shrineHp,
      shrineMaxHp: this.stage.shrineMaxHp,
      playerHp: this.playerHp,
      playerMaxHp: this.playerMaxHp,
      shurikenAmmo: this.shurikenAmmo,
      maxShurikenAmmo: this.maxShurikenAmmo,
      smokeCooldown: Math.max(0, this.smokeCooldown),
      smokeMaxCooldown: this.smokeMaxCooldown,
      smokeActiveTimer: Math.max(0, this.smokeActiveTimer),
      bossHp: boss ? boss.hp : null,
      bossMaxHp: boss ? boss.maxHp : null,
      bossName: boss ? 'Origami Oni — Titan of Folds' : null,
      elapsedSeconds: this.elapsedSeconds,
      score: { ...this.score },
      slashComboStep: this.slashComboStep,
      aimOnTarget: this.aimOnTarget,
      tackleCooldown: Math.max(0, this.tackleCooldown),
      tackleMaxCooldown: this.tackleMaxCooldown,
      tackleActive: this.actionLock === 'tackle',
      jumpCount: this.jumpCount,
      crouching: this.crouching,
      ukemiActive: this.actionLock === 'ukemi',
      runStamina: this.runStamina,
      runMaxStamina: this.runMaxStamina,
      runActive: this.runActive,
      runExhausted: this.runExhausted,
      pointerLocked: this.pointerLocked,
      endingState: this.pendingEnd ? (this.pendingEnd.victory ? 'victory' : 'defeat') : null,
      modelSource: this.modelSource,
      modelStatusText: this.modelStatusText,
      foundBones: this.foundBones,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    canvas.removeEventListener('contextmenu', this.handleContextMenu);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.removeEventListener('finished', this.handleMixerFinished);
    }

    this.clearEntities();
    if (this.builtEnv) {
      disposeObjectTree(this.builtEnv.group);
    }
    this.particles.dispose();
    this.textures.dispose();
    this.shurikenSharedGeo.dispose();
    this.shurikenSharedMat.dispose();
    this.smokeBubbleMesh.geometry.dispose();
    (this.smokeBubbleMesh.material as THREE.Material).dispose();
    this.smokeFloorMesh.geometry.dispose();
    (this.smokeFloorMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (canvas.parentNode === this.container) {
      this.container.removeChild(canvas);
    }
  }
}

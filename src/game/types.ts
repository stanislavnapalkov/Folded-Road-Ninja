export enum GameScreen {
  Splash = 'splash',
  Playing = 'playing',
  Paused = 'paused',
  StageClear = 'stage_clear',
  Defeat = 'defeat',
}

export enum EnemyType {
  Crane = 'crane',
  Fox = 'fox',
  Koi = 'koi',
  Bat = 'bat',
  Oni = 'oni',
}

export enum PlayStyle {
  Ghost = 'Ghost',
  Shadow = 'Shadow',
  Blade = 'Blade',
}

export enum RankTitle {
  UnseenFold = 'Unseen Fold',
  Ghost = 'Ghost',
  Shadow = 'Shadow',
  Blade = 'Blade',
}

export interface WaveSpawnEntry {
  type: EnemyType;
  count: number;
  interval: number;
  laneSpread: number;
  speedMultiplier?: number;
}

export interface WaveConfig {
  title: string;
  announcement: string;
  spawns: WaveSpawnEntry[];
}

export interface StagePalette {
  skyHex: string;
  fogHex: string;
  groundHex: string;
  pathHex: string;
  accentHex: string;
  ambientSkyHex: string;
  ambientGroundHex: string;
  keyLightHex: string;
  keyLightIntensity: number;
  fogDensity: number;
}

export interface StageConfig {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  timeOfDay: string;
  goal: string;
  ruleSummary: string;
  backdropImage: string;
  palette: StagePalette;
  hasWater: boolean;
  hasBridge: boolean;
  hasRain: boolean;
  hasLeaves: boolean;
  hasSunRays?: boolean;
  shrineMaxHp: number;
  parTimeSeconds: number;
  waves: WaveConfig[];
}

export interface ThreatIndicator {
  id: number;
  angle: number;
  dist: number;
  isBoss: boolean;
  nearShrine: boolean;
}

export interface ScoreBreakdown {
  total: number;
  ghostPoints: number;
  shadowPoints: number;
  bladePoints: number;
  unfolds: number;
  cuts: number;
  shurikenPins: number;
  combo: number;
  maxCombo: number;
  shrineDamageTaken: number;
  playerHitsTaken: number;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  style: PlayStyle | 'Alert';
  xPercent: number;
  yPercent: number;
}

export interface HudSnapshot {
  stageId: number;
  stageName: string;
  stageGoal: string;
  waveIndex: number;
  totalWaves: number;
  waveTitle: string;
  waveBanner: string | null;
  enemiesRemaining: number;
  threats: ThreatIndicator[];
  shrineHp: number;
  shrineMaxHp: number;
  playerHp: number;
  playerMaxHp: number;
  shurikenAmmo: number;
  maxShurikenAmmo: number;
  smokeCooldown: number;
  smokeMaxCooldown: number;
  smokeActiveTimer: number;
  bossHp: number | null;
  bossMaxHp: number | null;
  bossName: string | null;
  elapsedSeconds: number;
  score: ScoreBreakdown;
  slashComboStep: number;
  aimOnTarget: boolean;
  crouching: boolean;
  ukemiActive: boolean;
  tackleCooldown: number;
  tackleMaxCooldown: number;
  tackleActive: boolean;
  jumpCount: number;
  runStamina: number;
  runMaxStamina: number;
  runActive: boolean;
  runExhausted: boolean;
  pointerLocked: boolean;
  endingState: 'victory' | 'defeat' | null;
  modelSource: 'glb' | 'fallback';
  modelStatusText: string;
  foundBones: string[];
}

export interface StageResult {
  entryId?: string;
  localRunId?: string;
  savedLocally?: boolean;
  savedToCloud?: boolean;
  stageId: number;
  stageName: string;
  victory: boolean;
  reason: string;
  rank: RankTitle;
  elapsedSeconds: number;
  bonuses: Array<{ label: string; points: number }>;
  score: ScoreBreakdown;
  isNewBest: boolean;
}

export interface SavedStageRecord {
  bestScore: number;
  bestRank: RankTitle;
}

export interface ScoreboardEntry {
  id: string;
  authorId: string;
  cloudEntryId?: string;
  playerName: string;
  stageId: number;
  stageName: string;
  victory: boolean;
  score: number;
  ghostPoints: number;
  shadowPoints: number;
  bladePoints: number;
  rank: RankTitle;
  maxCombo: number;
  elapsedSeconds: number;
  unbrokenShrine: boolean;
  recordedAt: string;
}

export interface InputActions {
  moveX: number;
  moveZ: number;
  jumpPressed: boolean;
  shurikenPressed: boolean;
  slashPressed: boolean;
  unfoldPressed: boolean;
  smokePressed: boolean;
  crouchHeld: boolean;
  aimWorldX: number | null;
  aimWorldZ: number | null;
  cameraYawDelta: number;
}

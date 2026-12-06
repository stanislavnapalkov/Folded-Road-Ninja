import { EnemyType, RankTitle, StageConfig } from './types';

export const STAGES: StageConfig[] = [
  {
    id: 1,
    slug: 'bamboo-mile',
    name: 'Bamboo Mile',
    subtitle: 'Stage I · Warm Dawn',
    timeOfDay: 'Dawn',
    goal: 'Stop Cranes and Foxes advancing down the bamboo road before they breach the Torii Gate behind you.',
    ruleSummary:
      'Defend the torii road against patrolling Paper Cranes and agile Origami Foxes. Aim shurikens manually to stagger foes, then press Shift (Ukemy) to unfold them.',
    backdropImage: '/assets/aistudio/1-Bamboo-Mile_b92f8a9e.png',
    palette: {
      skyHex: '#e9dfc8',
      fogHex: '#e3d7be',
      groundHex: '#8d9262',
      pathHex: '#d1c2a3',
      accentHex: '#c9402b',
      ambientSkyHex: '#fff4dd',
      ambientGroundHex: '#636846',
      keyLightHex: '#ffe3b5',
      keyLightIntensity: 1.65,
      fogDensity: 0.013,
    },
    hasWater: false,
    hasBridge: false,
    hasRain: false,
    hasLeaves: false,
    hasSunRays: true,
    shrineMaxHp: 5,
    parTimeSeconds: 110,
    waves: [
      {
        title: 'Dawn Scouts',
        announcement: 'Paper Cranes glide down the Bamboo Mile',
        spawns: [
          { type: EnemyType.Crane, count: 4, interval: 1.8, laneSpread: 6.5, speedMultiplier: 0.95 },
        ],
      },
      {
        title: 'Grove Ambush',
        announcement: 'Origami Foxes dart between the stone lanterns',
        spawns: [
          { type: EnemyType.Fox, count: 4, interval: 1.4, laneSpread: 7.5, speedMultiplier: 1.0 },
          { type: EnemyType.Crane, count: 3, interval: 1.9, laneSpread: 6.0, speedMultiplier: 1.0 },
        ],
      },
      {
        title: 'Torii Vanguard',
        announcement: 'Final dawn wave approaching the shrine',
        spawns: [
          { type: EnemyType.Crane, count: 4, interval: 1.3, laneSpread: 7.5, speedMultiplier: 1.1 },
          { type: EnemyType.Fox, count: 5, interval: 1.2, laneSpread: 8.0, speedMultiplier: 1.08 },
        ],
      },
    ],
  },
  {
    id: 2,
    slug: 'lantern-ferry',
    name: 'Lantern Ferry',
    subtitle: 'Stage II · Moonlit Night',
    timeOfDay: 'Night',
    goal: 'Guard the lantern dock against leaping river Koi on both flanks and night Cranes flying down the road.',
    ruleSummary:
      'Leaping Origami Koi bound from the moonlit river alongside lantern Cranes across four night waves. Use Ink Smoke (G) to slow crowded lanes.',
    backdropImage: '/assets/aistudio/2-Lantern-Ferry_8c5bb817.png',
    palette: {
      skyHex: '#13192b',
      fogHex: '#171e33',
      groundHex: '#1d2432',
      pathHex: '#5c5045',
      accentHex: '#f0a23a',
      ambientSkyHex: '#3f5382',
      ambientGroundHex: '#121622',
      keyLightHex: '#9eb8e8',
      keyLightIntensity: 0.72,
      fogDensity: 0.019,
    },
    hasWater: true,
    hasBridge: false,
    hasRain: false,
    hasLeaves: false,
    hasSunRays: false,
    shrineMaxHp: 5,
    parTimeSeconds: 165,
    waves: [
      {
        title: 'River Crossing',
        announcement: 'Origami Koi leap from the lantern river',
        spawns: [
          { type: EnemyType.Koi, count: 5, interval: 1.3, laneSpread: 7.5, speedMultiplier: 1.0 },
          { type: EnemyType.Crane, count: 3, interval: 1.8, laneSpread: 6.5, speedMultiplier: 1.05 },
        ],
      },
      {
        title: 'Twilight Surge',
        announcement: 'Foxes rush the ferry planks',
        spawns: [
          { type: EnemyType.Fox, count: 5, interval: 1.15, laneSpread: 7.5, speedMultiplier: 1.1 },
          { type: EnemyType.Koi, count: 4, interval: 1.3, laneSpread: 8.0, speedMultiplier: 1.1 },
        ],
      },
      {
        title: 'Ferry Siege',
        announcement: 'Combined river and sky assault',
        spawns: [
          { type: EnemyType.Crane, count: 5, interval: 1.2, laneSpread: 7.5, speedMultiplier: 1.15 },
          { type: EnemyType.Koi, count: 5, interval: 1.1, laneSpread: 8.0, speedMultiplier: 1.15 },
          { type: EnemyType.Fox, count: 4, interval: 1.2, laneSpread: 7.0, speedMultiplier: 1.12 },
        ],
      },
      {
        title: 'Moonlit Armada',
        announcement: 'Final dusk surge floods the lantern ferry docks',
        spawns: [
          { type: EnemyType.Koi, count: 6, interval: 1.0, laneSpread: 8.2, speedMultiplier: 1.18 },
          { type: EnemyType.Crane, count: 4, interval: 1.15, laneSpread: 7.5, speedMultiplier: 1.18 },
          { type: EnemyType.Fox, count: 5, interval: 1.05, laneSpread: 7.5, speedMultiplier: 1.18 },
        ],
      },
    ],
  },
  {
    id: 3,
    slug: 'rain-bridge',
    name: 'Rain Bridge',
    subtitle: 'Stage III · Monsoon Crossing',
    timeOfDay: 'Storm',
    goal: 'Hold the narrow vermilion bridge against swooping Bats, Fox packs, and storm-driven river Koi.',
    ruleSummary:
      'Five waves beneath driving monsoon rain. Origami Bats swoop swiftly while Fox packs and Koi converge on the vermilion bridge.',
    backdropImage: '/assets/aistudio/4-Rain-Bridge_c9154254.png',
    palette: {
      skyHex: '#6c7375',
      fogHex: '#6d7476',
      groundHex: '#4f574d',
      pathHex: '#a44835',
      accentHex: '#d45137',
      ambientSkyHex: '#b8c3c7',
      ambientGroundHex: '#3c423b',
      keyLightHex: '#e6edf0',
      keyLightIntensity: 1.25,
      fogDensity: 0.02,
    },
    hasWater: true,
    hasBridge: true,
    hasRain: true,
    hasLeaves: false,
    shrineMaxHp: 4,
    parTimeSeconds: 215,
    waves: [
      {
        title: 'Monsoon Wing',
        announcement: 'Origami Bats dart across the rain bridge',
        spawns: [
          { type: EnemyType.Bat, count: 6, interval: 1.05, laneSpread: 7.5, speedMultiplier: 1.05 },
          { type: EnemyType.Crane, count: 3, interval: 1.7, laneSpread: 6.5, speedMultiplier: 1.15 },
        ],
      },
      {
        title: 'Bridge Stampede',
        announcement: 'Fox packs charge beneath the downpour',
        spawns: [
          { type: EnemyType.Fox, count: 6, interval: 1.0, laneSpread: 6.8, speedMultiplier: 1.2 },
          { type: EnemyType.Bat, count: 5, interval: 1.0, laneSpread: 8.0, speedMultiplier: 1.1 },
        ],
      },
      {
        title: 'Storm Surge',
        announcement: 'Relentless waves test the vermilion span',
        spawns: [
          { type: EnemyType.Crane, count: 5, interval: 1.1, laneSpread: 7.5, speedMultiplier: 1.22 },
          { type: EnemyType.Fox, count: 6, interval: 1.0, laneSpread: 6.5, speedMultiplier: 1.22 },
          { type: EnemyType.Bat, count: 6, interval: 0.9, laneSpread: 8.0, speedMultiplier: 1.18 },
        ],
      },
      {
        title: 'Floodgate Leap',
        announcement: 'Storm-driven Koi vault over the bridge rails',
        spawns: [
          { type: EnemyType.Koi, count: 6, interval: 0.95, laneSpread: 7.2, speedMultiplier: 1.22 },
          { type: EnemyType.Bat, count: 6, interval: 0.95, laneSpread: 7.5, speedMultiplier: 1.2 },
          { type: EnemyType.Fox, count: 4, interval: 1.1, laneSpread: 6.5, speedMultiplier: 1.2 },
        ],
      },
      {
        title: 'Typhoon Gauntlet',
        announcement: 'Final storm squall descends upon the shrine gate',
        spawns: [
          { type: EnemyType.Crane, count: 6, interval: 1.0, laneSpread: 7.5, speedMultiplier: 1.26 },
          { type: EnemyType.Fox, count: 7, interval: 0.95, laneSpread: 6.8, speedMultiplier: 1.26 },
          { type: EnemyType.Bat, count: 7, interval: 0.85, laneSpread: 7.8, speedMultiplier: 1.24 },
        ],
      },
    ],
  },
  {
    id: 4,
    slug: 'shrine-of-seams',
    name: 'Shrine of Seams',
    subtitle: 'Stage IV · Autumn Boss Stand',
    timeOfDay: 'Crimson Dusk',
    goal: 'Defend the maple courtyard across six waves and sever the Origami Oni’s three golden seams.',
    ruleSummary:
      'Hold the maple-leaf courtyard across six intense waves and vanquish the towering Origami Oni! Sever its three golden seams with 3-hit combos and Ukemy finishers.',
    backdropImage: '/assets/aistudio/7-Shrine-of-Seams_67bb36d0.png',
    palette: {
      skyHex: '#8d5b4c',
      fogHex: '#8c5d4e',
      groundHex: '#6c5a46',
      pathHex: '#b9a68a',
      accentHex: '#e5a93c',
      ambientSkyHex: '#f4c8a4',
      ambientGroundHex: '#46372c',
      keyLightHex: '#ffbe82',
      keyLightIntensity: 1.5,
      fogDensity: 0.014,
    },
    hasWater: false,
    hasBridge: false,
    hasRain: false,
    hasLeaves: true,
    shrineMaxHp: 4,
    parTimeSeconds: 280,
    waves: [
      {
        title: 'Maple Guard',
        announcement: 'Origami vanguard enters the shrine courtyard',
        spawns: [
          { type: EnemyType.Fox, count: 5, interval: 1.1, laneSpread: 8.0, speedMultiplier: 1.2 },
          { type: EnemyType.Bat, count: 5, interval: 1.0, laneSpread: 8.0, speedMultiplier: 1.15 },
        ],
      },
      {
        title: 'Crimson Chorus',
        announcement: 'Cranes and Foxes flank the stone lanterns',
        spawns: [
          { type: EnemyType.Crane, count: 5, interval: 1.15, laneSpread: 8.0, speedMultiplier: 1.24 },
          { type: EnemyType.Fox, count: 5, interval: 1.05, laneSpread: 7.5, speedMultiplier: 1.24 },
          { type: EnemyType.Bat, count: 4, interval: 1.0, laneSpread: 8.0, speedMultiplier: 1.2 },
        ],
      },
      {
        title: 'Scarlet Ambush',
        announcement: 'Bat flocks dive through the falling autumn leaves',
        spawns: [
          { type: EnemyType.Bat, count: 7, interval: 0.9, laneSpread: 8.2, speedMultiplier: 1.24 },
          { type: EnemyType.Fox, count: 6, interval: 1.0, laneSpread: 7.8, speedMultiplier: 1.24 },
        ],
      },
      {
        title: 'Ember Spiral',
        announcement: 'Armored packs press toward the sacred torii',
        spawns: [
          { type: EnemyType.Crane, count: 6, interval: 1.05, laneSpread: 8.2, speedMultiplier: 1.26 },
          { type: EnemyType.Fox, count: 7, interval: 0.95, laneSpread: 7.8, speedMultiplier: 1.26 },
          { type: EnemyType.Bat, count: 5, interval: 0.95, laneSpread: 8.0, speedMultiplier: 1.24 },
        ],
      },
      {
        title: 'Gate of Ash',
        announcement: 'Heavy crimson vanguard before the Titan awakens',
        spawns: [
          { type: EnemyType.Crane, count: 6, interval: 1.0, laneSpread: 8.0, speedMultiplier: 1.28 },
          { type: EnemyType.Fox, count: 8, interval: 0.9, laneSpread: 8.2, speedMultiplier: 1.28 },
          { type: EnemyType.Bat, count: 6, interval: 0.9, laneSpread: 8.2, speedMultiplier: 1.26 },
        ],
      },
      {
        title: 'The Origami Oni',
        announcement: 'The Titan of Folds awakens! Sever its three red seams!',
        spawns: [
          { type: EnemyType.Oni, count: 1, interval: 1.0, laneSpread: 0.5, speedMultiplier: 1.0 },
          { type: EnemyType.Fox, count: 4, interval: 3.5, laneSpread: 7.5, speedMultiplier: 1.15 },
          { type: EnemyType.Bat, count: 4, interval: 3.2, laneSpread: 8.0, speedMultiplier: 1.1 },
        ],
      },
    ],
  },
];

const CALLSIGN_KEY = 'folded_road_ninja_callsign_v1';
const MOUSE_SENS_KEY = 'folded_road_ninja_mouse_sens_v1';

export function loadMouseSensitivity(): number {
  try {
    const raw = window.localStorage.getItem(MOUSE_SENS_KEY);
    if (!raw) return 1.0;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return 1.0;
    return Math.min(2.0, Math.max(0.3, parsed));
  } catch {
    return 1.0;
  }
}

export function saveMouseSensitivity(value: number): number {
  const clamped = Math.round(Math.min(2.0, Math.max(0.3, value)) * 100) / 100;
  try {
    window.localStorage.setItem(MOUSE_SENS_KEY, String(clamped));
  } catch {
    // Ignore storage errors
  }
  return clamped;
}

export function loadCallsign(): string {
  try {
    const saved = window.localStorage.getItem(CALLSIGN_KEY);
    return saved && saved.trim() ? saved.trim().slice(0, 24) : 'Folded Shinobi';
  } catch {
    return 'Folded Shinobi';
  }
}

export function saveCallsign(name: string): string {
  const clean = name.trim().slice(0, 24) || 'Folded Shinobi';
  try {
    window.localStorage.setItem(CALLSIGN_KEY, clean);
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function getRankColorClass(rank: RankTitle): string {
  switch (rank) {
    case RankTitle.UnseenFold:
      return 'text-[#f4c95d]';
    case RankTitle.Ghost:
      return 'text-[#e5a93c]';
    case RankTitle.Shadow:
      return 'text-[#a5b4fc]';
    case RankTitle.Blade:
    default:
      return 'text-[#e06a56]';
  }
}

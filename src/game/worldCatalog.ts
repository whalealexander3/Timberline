import type { MapId, SpeciesId, TimeOfDay } from './types';

export interface SpeciesMeta {
  id: SpeciesId;
  name: string;
  basePoints: number;
  maxHp: number;
  walkSpeed: number;
  fleeSpeed: number;
  trackScale: number;
  baseHipHeight: number;
  baseScale: number;
}

export const SPECIES_META: Record<SpeciesId, SpeciesMeta> = {
  whitetail: {
    id: 'whitetail',
    name: 'Whitetail Buck',
    basePoints: 180,
    maxHp: 100,
    walkSpeed: 2.1,
    fleeSpeed: 10.5,
    trackScale: 0.28,
    baseHipHeight: 0.88,
    baseScale: 0.96,
  },
  elk: {
    id: 'elk',
    name: 'Alpine Bull Elk',
    basePoints: 280,
    maxHp: 120,
    walkSpeed: 1.85,
    fleeSpeed: 9.6,
    trackScale: 0.36,
    baseHipHeight: 0.88,
    baseScale: 1.32,
  },
  boar: {
    id: 'boar',
    name: 'Mountain Boar',
    basePoints: 220,
    maxHp: 100,
    walkSpeed: 2.4,
    fleeSpeed: 11.2,
    trackScale: 0.23,
    baseHipHeight: 0.52,
    baseScale: 0.78,
  },
  moose: {
    id: 'moose',
    name: 'Bull Moose',
    basePoints: 360,
    maxHp: 165,
    walkSpeed: 1.65,
    fleeSpeed: 8.8,
    trackScale: 0.44,
    baseHipHeight: 0.94,
    baseScale: 1.48,
  },
  bear: {
    id: 'bear',
    name: 'Grizzly Bear',
    basePoints: 380,
    maxHp: 180,
    walkSpeed: 1.8,
    fleeSpeed: 9.8,
    trackScale: 0.42,
    baseHipHeight: 0.62,
    baseScale: 1.24,
  },
  wolf: {
    id: 'wolf',
    name: 'Gray Wolf',
    basePoints: 260,
    maxHp: 85,
    walkSpeed: 2.6,
    fleeSpeed: 12.6,
    trackScale: 0.22,
    baseHipHeight: 0.7,
    baseScale: 0.86,
  },
  bighorn: {
    id: 'bighorn',
    name: 'Bighorn Ram',
    basePoints: 310,
    maxHp: 115,
    walkSpeed: 2.15,
    fleeSpeed: 10.8,
    trackScale: 0.26,
    baseHipHeight: 0.78,
    baseScale: 0.94,
  },
  fox: {
    id: 'fox',
    name: 'Red Fox',
    basePoints: 190,
    maxHp: 60,
    walkSpeed: 2.8,
    fleeSpeed: 13.0,
    trackScale: 0.16,
    baseHipHeight: 0.56,
    baseScale: 0.62,
  },
};

export const ALL_SPECIES: SpeciesId[] = [
  'whitetail',
  'elk',
  'boar',
  'moose',
  'bear',
  'wolf',
  'bighorn',
  'fox',
];

export interface MapTimePreset {
  skyTop: number;
  skyHorizon: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fogColor: number;
  fogDensity: number;
  exposure: number;
}

export interface MapConfig {
  id: MapId;
  name: string;
  shortName: string;
  subtitle: string;
  badgeColor: string;
  waterColor: number;
  waterOpacity: number;
  // Terrain vertex color hexes
  groundGrass: number;
  groundMoss: number;
  groundSand: number;
  groundRock: number;
  groundSnow: number;
  // Ground tile base hex
  tileBase: string;
  // Tree / flora styling
  pineStyle: 'conifer' | 'snow_spruce' | 'juniper' | 'autumn_pine';
  pineCount: number;
  pineTrunk: number;
  pineRgbBase: [number, number, number];
  pineRgbSpread: [number, number, number];
  aspenCount: number;
  aspenTrunk: number;
  aspenRgbBase: [number, number, number];
  aspenRgbSpread: [number, number, number];
  rockColor: [number, number, number];
  grassRgbBase: [number, number, number];
  grassRgbSpread: [number, number, number];
  particleColor: number;
  particleSize: number;
  particleOpacity: number;
  // Wildlife roster (initial spawn list) & respawn pool
  roster: SpeciesId[];
  respawnPool: SpeciesId[];
  // Lighting presets
  timePresets: Record<TimeOfDay, MapTimePreset>;
  // Minimap RGB palette
  minimap: {
    deepWater: [number, number, number];
    shallowWater: [number, number, number];
    sand: [number, number, number];
    meadow: [number, number, number];
    forest: [number, number, number];
    rock: [number, number, number];
    snow: [number, number, number];
  };
}

export const MAP_CONFIGS: Record<MapId, MapConfig> = {
  timberline: {
    id: 'timberline',
    name: 'Timberline Valley',
    shortName: 'Timberline',
    subtitle: 'Alpine conifer ridges & glacial creek',
    badgeColor: '#6ee7b7',
    waterColor: 0x2f535b,
    waterOpacity: 0.86,
    groundGrass: 0x6d7d4e,
    groundMoss: 0x4c5f3a,
    groundSand: 0x9b8c72,
    groundRock: 0x6c6e6b,
    groundSnow: 0xd8ddd8,
    tileBase: '#5c6b47',
    pineStyle: 'conifer',
    pineCount: 260,
    pineTrunk: 0x4b382a,
    pineRgbBase: [0.16, 0.29, 0.17],
    pineRgbSpread: [0.07, 0.11, 0.05],
    aspenCount: 65,
    aspenTrunk: 0xd9d4c7,
    aspenRgbBase: [0.78, 0.56, 0.18],
    aspenRgbSpread: [0.14, 0.16, 0.08],
    rockColor: [0.36, 0.365, 0.35],
    grassRgbBase: [0.36, 0.44, 0.21],
    grassRgbSpread: [0.16, 0.14, 0.06],
    particleColor: 0xf7e8c8,
    particleSize: 0.18,
    particleOpacity: 0.42,
    roster: [
      'whitetail',
      'whitetail',
      'whitetail',
      'elk',
      'elk',
      'elk',
      'boar',
      'boar',
      'wolf',
      'wolf',
      'bear',
      'fox',
    ],
    respawnPool: ['whitetail', 'elk', 'boar', 'wolf', 'bear', 'fox'],
    timePresets: {
      dawn: {
        skyTop: 0x324b69,
        skyHorizon: 0xd9a074,
        sunColor: 0xffc68a,
        sunIntensity: 2.3,
        sunPos: [95, 36, -75],
        hemiSky: 0x89a8c9,
        hemiGround: 0x3b352a,
        hemiIntensity: 0.72,
        fogColor: 0xc29e7e,
        fogDensity: 0.0088,
        exposure: 1.06,
      },
      midday: {
        skyTop: 0x4578a8,
        skyHorizon: 0xc9dce6,
        sunColor: 0xfff5e0,
        sunIntensity: 2.6,
        sunPos: [65, 115, 55],
        hemiSky: 0xaed4ef,
        hemiGround: 0x4a4c36,
        hemiIntensity: 0.85,
        fogColor: 0xc1d5df,
        fogDensity: 0.0068,
        exposure: 1.05,
      },
      dusk: {
        skyTop: 0x222b44,
        skyHorizon: 0xc9704c,
        sunColor: 0xff9359,
        sunIntensity: 2.0,
        sunPos: [-105, 28, -60],
        hemiSky: 0x6c7596,
        hemiGround: 0x2a2420,
        hemiIntensity: 0.65,
        fogColor: 0x8f6254,
        fogDensity: 0.0095,
        exposure: 1.0,
      },
    },
    minimap: {
      deepWater: [34, 72, 92],
      shallowWater: [56, 108, 128],
      sand: [132, 118, 92],
      meadow: [88, 104, 64],
      forest: [60, 76, 48],
      rock: [94, 98, 96],
      snow: [196, 204, 198],
    },
  },

  frostpeak: {
    id: 'frostpeak',
    name: 'Frostpeak Tundra',
    shortName: 'Frostpeak',
    subtitle: 'Snow-swept basins & icy granite crags',
    badgeColor: '#bae6fd',
    waterColor: 0xb6d9ec,
    waterOpacity: 0.98,
    groundGrass: 0xcbd5dc,
    groundMoss: 0x8d9ea8,
    groundSand: 0x6b7780,
    groundRock: 0x566068,
    groundSnow: 0xeaf2f6,
    tileBase: '#d4dee4',
    pineStyle: 'snow_spruce',
    pineCount: 240,
    pineTrunk: 0x3b312a,
    pineRgbBase: [0.16, 0.25, 0.27],
    pineRgbSpread: [0.08, 0.09, 0.08],
    aspenCount: 30,
    aspenTrunk: 0xe4e8ec,
    aspenRgbBase: [0.76, 0.84, 0.88],
    aspenRgbSpread: [0.1, 0.08, 0.08],
    rockColor: [0.34, 0.39, 0.44],
    grassRgbBase: [0.62, 0.68, 0.72],
    grassRgbSpread: [0.12, 0.12, 0.1],
    particleColor: 0xf0f8ff,
    particleSize: 0.24,
    particleOpacity: 0.72,
    roster: [
      'moose',
      'moose',
      'elk',
      'elk',
      'wolf',
      'wolf',
      'wolf',
      'bear',
      'bear',
      'bighorn',
      'bighorn',
      'fox',
    ],
    respawnPool: ['moose', 'elk', 'wolf', 'bear', 'bighorn', 'fox'],
    timePresets: {
      dawn: {
        skyTop: 0x2f4b6e,
        skyHorizon: 0xd0d9e8,
        sunColor: 0xffdfc2,
        sunIntensity: 2.2,
        sunPos: [90, 32, -80],
        hemiSky: 0xb7d2ec,
        hemiGround: 0x5a6874,
        hemiIntensity: 0.9,
        fogColor: 0xc2d1e0,
        fogDensity: 0.0085,
        exposure: 1.0,
      },
      midday: {
        skyTop: 0x3e6f9e,
        skyHorizon: 0xd9e8f2,
        sunColor: 0xffffff,
        sunIntensity: 2.4,
        sunPos: [55, 108, 60],
        hemiSky: 0xcce4f7,
        hemiGround: 0x707f8c,
        hemiIntensity: 0.98,
        fogColor: 0xd2e2ed,
        fogDensity: 0.0066,
        exposure: 0.96,
      },
      dusk: {
        skyTop: 0x1c2842,
        skyHorizon: 0x8ea0c4,
        sunColor: 0xffb38a,
        sunIntensity: 1.85,
        sunPos: [-100, 26, -65],
        hemiSky: 0x768ab0,
        hemiGround: 0x3c4652,
        hemiIntensity: 0.72,
        fogColor: 0x7d90b0,
        fogDensity: 0.0098,
        exposure: 1.0,
      },
    },
    minimap: {
      deepWater: [28, 64, 88],
      shallowWater: [52, 98, 124],
      sand: [110, 120, 128],
      meadow: [182, 194, 202],
      forest: [122, 140, 148],
      rock: [88, 96, 104],
      snow: [222, 232, 238],
    },
  },

  redrock: {
    id: 'redrock',
    name: 'Redrock Canyon',
    shortName: 'Redrock',
    subtitle: 'Sun-baked mesas & turquoise oasis river',
    badgeColor: '#fdba74',
    waterColor: 0x2d7b7c,
    waterOpacity: 0.84,
    groundGrass: 0xc18555,
    groundMoss: 0x9c623d,
    groundSand: 0xd4a472,
    groundRock: 0x8c4b32,
    groundSnow: 0xc47e54,
    tileBase: '#b87c4e',
    pineStyle: 'juniper',
    pineCount: 145,
    pineTrunk: 0x5c3c28,
    pineRgbBase: [0.34, 0.39, 0.22],
    pineRgbSpread: [0.1, 0.1, 0.06],
    aspenCount: 35,
    aspenTrunk: 0x75523b,
    aspenRgbBase: [0.72, 0.44, 0.2],
    aspenRgbSpread: [0.12, 0.1, 0.06],
    rockColor: [0.58, 0.31, 0.2],
    grassRgbBase: [0.64, 0.52, 0.28],
    grassRgbSpread: [0.16, 0.12, 0.08],
    particleColor: 0xecc79b,
    particleSize: 0.22,
    particleOpacity: 0.44,
    roster: [
      'bighorn',
      'bighorn',
      'bighorn',
      'boar',
      'boar',
      'boar',
      'whitetail',
      'whitetail',
      'wolf',
      'wolf',
      'fox',
      'fox',
    ],
    respawnPool: ['bighorn', 'boar', 'whitetail', 'wolf', 'fox'],
    timePresets: {
      dawn: {
        skyTop: 0x45587c,
        skyHorizon: 0xebb07a,
        sunColor: 0xffc88a,
        sunIntensity: 2.5,
        sunPos: [98, 40, -70],
        hemiSky: 0xdfb996,
        hemiGround: 0x6e472d,
        hemiIntensity: 0.78,
        fogColor: 0xd9a87c,
        fogDensity: 0.0068,
        exposure: 1.04,
      },
      midday: {
        skyTop: 0x2e6da8,
        skyHorizon: 0xebd2b0,
        sunColor: 0xfff0d4,
        sunIntensity: 2.8,
        sunPos: [55, 122, 48],
        hemiSky: 0xbed6eb,
        hemiGround: 0x7d5336,
        hemiIntensity: 0.88,
        fogColor: 0xe0c4a2,
        fogDensity: 0.0054,
        exposure: 1.0,
      },
      dusk: {
        skyTop: 0x2d243b,
        skyHorizon: 0xd96b43,
        sunColor: 0xff824c,
        sunIntensity: 2.25,
        sunPos: [-105, 24, -55],
        hemiSky: 0x996d70,
        hemiGround: 0x47281a,
        hemiIntensity: 0.68,
        fogColor: 0xb0664a,
        fogDensity: 0.0082,
        exposure: 1.04,
      },
    },
    minimap: {
      deepWater: [28, 92, 96],
      shallowWater: [52, 134, 132],
      sand: [204, 162, 114],
      meadow: [182, 128, 82],
      forest: [138, 90, 56],
      rock: [132, 70, 48],
      snow: [186, 118, 78],
    },
  },

  golden_basin: {
    id: 'golden_basin',
    name: 'Golden Basin',
    shortName: 'Golden Basin',
    subtitle: 'Crimson autumn groves & misty wetlands',
    badgeColor: '#fcd34d',
    waterColor: 0x2e4a44,
    waterOpacity: 0.86,
    groundGrass: 0x8f7d42,
    groundMoss: 0x5c4f2e,
    groundSand: 0x8c775c,
    groundRock: 0x575652,
    groundSnow: 0x9b8e78,
    tileBase: '#736538',
    pineStyle: 'autumn_pine',
    pineCount: 185,
    pineTrunk: 0x453224,
    pineRgbBase: [0.22, 0.28, 0.16],
    pineRgbSpread: [0.08, 0.09, 0.04],
    aspenCount: 120,
    aspenTrunk: 0xc9bfb0,
    aspenRgbBase: [0.78, 0.34, 0.12],
    aspenRgbSpread: [0.18, 0.32, 0.08],
    rockColor: [0.32, 0.31, 0.3],
    grassRgbBase: [0.54, 0.44, 0.2],
    grassRgbSpread: [0.18, 0.14, 0.06],
    particleColor: 0xf4b668,
    particleSize: 0.24,
    particleOpacity: 0.56,
    roster: [
      'moose',
      'moose',
      'elk',
      'elk',
      'whitetail',
      'whitetail',
      'bear',
      'bear',
      'boar',
      'boar',
      'fox',
      'fox',
    ],
    respawnPool: ['moose', 'elk', 'whitetail', 'bear', 'boar', 'fox'],
    timePresets: {
      dawn: {
        skyTop: 0x3b4459,
        skyHorizon: 0xdca165,
        sunColor: 0xffba73,
        sunIntensity: 2.3,
        sunPos: [92, 34, -78],
        hemiSky: 0xbdab95,
        hemiGround: 0x423322,
        hemiIntensity: 0.74,
        fogColor: 0xc49c74,
        fogDensity: 0.0094,
        exposure: 1.04,
      },
      midday: {
        skyTop: 0x4e7496,
        skyHorizon: 0xd6cbb8,
        sunColor: 0xffecd0,
        sunIntensity: 2.5,
        sunPos: [62, 110, 52],
        hemiSky: 0xc4d4e0,
        hemiGround: 0x54452c,
        hemiIntensity: 0.84,
        fogColor: 0xc9beaa,
        fogDensity: 0.0074,
        exposure: 1.04,
      },
      dusk: {
        skyTop: 0x242238,
        skyHorizon: 0xc9693d,
        sunColor: 0xff8b4d,
        sunIntensity: 2.0,
        sunPos: [-102, 26, -62],
        hemiSky: 0x806a78,
        hemiGround: 0x2e2118,
        hemiIntensity: 0.66,
        fogColor: 0x8c5b46,
        fogDensity: 0.0102,
        exposure: 1.02,
      },
    },
    minimap: {
      deepWater: [28, 62, 58],
      shallowWater: [48, 88, 82],
      sand: [132, 114, 88],
      meadow: [138, 120, 62],
      forest: [124, 72, 40],
      rock: [84, 82, 78],
      snow: [162, 146, 122],
    },
  },
};

export const MAP_ORDER: MapId[] = [
  'timberline',
  'frostpeak',
  'redrock',
  'golden_basin',
];

export const VALID_MAP_IDS = new Set<MapId>(MAP_ORDER);

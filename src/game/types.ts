export type SpeciesId =
  | 'whitetail'
  | 'elk'
  | 'boar'
  | 'moose'
  | 'bear'
  | 'wolf'
  | 'bighorn'
  | 'fox';

export type MapId = 'timberline' | 'frostpeak' | 'redrock' | 'golden_basin';

export type FishSpeciesId = 'brook_trout' | 'cutthroat' | 'kokanee' | 'steelhead';

export type WeaponId = 'rifle' | 'crossbow' | 'blowgun' | 'rod';

export type FishingPhase = 'idle' | 'waiting' | 'bite' | 'reeling';

export interface FishingSnapshot {
  phase: FishingPhase;
  canCast: boolean;
  progress: number; // 0..100
  tension: number; // 0..1
  isThrashing: boolean;
  hookedFishName: string | null;
  lastCatch: {
    id: number;
    speciesName: string;
    weightKg: number;
    grade: TrophyGrade;
    scoreAwarded: number;
    creditsAwarded: number;
  } | null;
}

export type TrophyGrade = 'Bronze' | 'Silver' | 'Gold' | 'Diamond';

export type TimeOfDay = 'dawn' | 'midday' | 'dusk';

export type GameMode = 'expedition' | 'freehunt';

export type AnimalState =
  | 'grazing'
  | 'wandering'
  | 'alert'
  | 'fleeing'
  | 'attracted'
  | 'chasing'
  | 'downed';

export type HitZone = 'vital' | 'head' | 'body';

export interface TrophyRecord {
  id: string;
  species: SpeciesId;
  speciesName: string;
  grade: TrophyGrade;
  trophyFactor?: number;
  hitZone: HitZone;
  distanceMeters: number;
  score: number;
  claimedBonus: boolean;
  timestamp: number;
}

export interface MountedSlot {
  slotIndex: number;
  trophyId: string;
  species: SpeciesId;
  speciesName: string;
  grade: TrophyGrade;
  trophyFactor: number;
  distanceMeters: number;
  score: number;
}

export type UpgradeId =
  | 'rifle_mag'
  | 'crossbow_limbs'
  | 'blowgun_venom'
  | 'stealth_boots'
  | 'steady_lungs'
  | 'pro_tackle'
  | 'padded_vest'
  | 'kevlar_parka';

export type ConsumableId = 'scent_mask' | 'match_ammo' | 'bandage' | 'trauma_kit';

export type BagItemKind = 'game' | 'fish';

export interface BagItem {
  id: string;
  kind: BagItemKind;
  name: string;
  detail: string;
  grade: TrophyGrade;
  sellPrice: number;
  timestamp: number;
}

export type NpcId = 'boone' | 'maeve' | 'hank';

export interface NearbyInteractable {
  kind: 'shop' | 'npc';
  id: NpcId;
  name: string;
  role: string;
  prompt: string;
  distance: number;
}

export interface NpcDialogueData {
  npcId: NpcId;
  name: string;
  role: string;
  greeting: string;
  lines: string[];
  canOpenShop?: boolean;
  canAdvanceTime?: boolean;
}

export interface CompassMarker {
  id: string;
  angleDeg: number; // relative to player forward (-180..180)
  distance: number;
  kind: 'downed' | 'call' | 'track' | 'shop' | 'hunter';
  species?: SpeciesId;
  color?: string;
}

export type MinimapMarkerKind =
  | 'animal'
  | 'attracted'
  | 'predator'
  | 'poacher'
  | 'loot'
  | 'downed'
  | 'hunter';

export interface MinimapMarker {
  id: string;
  x: number;
  z: number;
  kind: MinimapMarkerKind;
  color?: string;
}

export interface MinimapSnapshot {
  playerX: number;
  playerZ: number;
  yaw: number;
  shopX: number;
  shopZ: number;
  markers: MinimapMarker[];
}

export interface HitFeedback {
  id: number;
  speciesName: string;
  hitZone: HitZone;
  distanceMeters: number;
  scoreAwarded: number;
  grade: TrophyGrade;
  isKill: boolean;
}

export interface HudSnapshot {
  phase: 'title' | 'playing' | 'paused' | 'summary' | 'home';
  mode: GameMode;
  mapId: MapId;
  timeOfDay: TimeOfDay;
  score: number;
  highScore: number;
  credits: number;
  hp: number;
  maxHp: number;
  bandages: number;
  damageFlash: number; // 0..1
  isKnockedOut: boolean;
  knockoutReason?: 'bear' | 'poacher' | null;
  upgrades: UpgradeId[];
  scentMaskRemaining: number;
  matchAmmoRemaining: number;
  harvests: number;
  fishCaught: number;
  bag: BagItem[];
  shotsFired: number;
  shotsHit: number;
  timeRemaining: number; // seconds for expedition mode
  weapon: WeaponId;
  weaponName: string;
  ammo: number;
  maxAmmo: number;
  isReloading: boolean;
  isScoped: boolean;
  isThirdPerson: boolean;
  isCrouching: boolean;
  isHoldingBreath: boolean;
  stamina: number; // 0..1
  breathMeter: number; // 0..1
  rangeMeters: number | null; // live laser rangefinder in scope
  hoveredSpecies: string | null;
  windSpeedMps: number;
  windAngleDeg: number;
  headingDeg: number;
  pointerLocked: boolean;
  nearbyClaimable: {
    id: string;
    speciesName: string;
    distance: number;
  } | null;
  nearbyLoot: {
    id: string;
    amount: number;
    distance: number;
  } | null;
  nearbyInteractable: NearbyInteractable | null;
  aimedPlaqueIndex: number | null;
  callCooldown: number; // 0..1
  compassMarkers: CompassMarker[];
  minimap: MinimapSnapshot;
  lastHit: HitFeedback | null;
  fishing: FishingSnapshot;
  muted: boolean;
  sfxEnabled: boolean;
  sfxVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  mpRoomCode: string | null;
  mpPlayerCount: number;
  inSafezone: boolean;
}

export type SaveLocation = 'title' | 'field' | 'lodge';

export interface SaveFilePayload {
  version: 1;
  name: string;
  savedAt: number;
  location: SaveLocation;
  mode: GameMode;
  mapId?: MapId;
  timeOfDay: TimeOfDay;
  score: number;
  highScore: number;
  credits: number;
  hp?: number;
  bandages?: number;
  upgrades: UpgradeId[];
  bag: BagItem[];
  trophies: TrophyRecord[];
  mountedTrophies: MountedSlot[];
  harvests: number;
  fishCaught: number;
  shotsFired: number;
  shotsHit: number;
  timeRemaining: number;
  scentMaskRemaining: number;
  matchAmmoRemaining: number;
  weapon: WeaponId;
  weaponAmmo: Record<WeaponId, number>;
  windSpeedMps: number;
  windAngleDeg: number;
  player: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    isCrouching: boolean;
  };
}

export interface SaveSlotEntry {
  slotIndex: number;
  data: SaveFilePayload | null;
}


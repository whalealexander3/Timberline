import {
  HitZone,
  MapId,
  SpeciesId,
  TimeOfDay,
  TrophyGrade,
  WeaponId,
} from './types';

export type PlayerLocation = 'title' | 'field' | 'lodge';

export type AnimalStateKind =
  | 'grazing'
  | 'wandering'
  | 'alert'
  | 'fleeing'
  | 'attracted'
  | 'chasing'
  | 'downed';

export interface RoomSummary {
  roomCode: string;
  playerCount: number;
  maxPlayers: number;
  timeOfDay: TimeOfDay;
  mapId: MapId;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  color: string;
  location: PlayerLocation;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  weapon: WeaponId;
  isCrouching: boolean;
  isMoving: boolean;
  isSprinting: boolean;
  isGrounded: boolean;
  score: number;
  harvests: number;
  fishCaught: number;
}

export interface SyncedAnimalSnapshot {
  id: string;
  species: SpeciesId;
  speciesName: string;
  grade: TrophyGrade;
  trophyFactor: number;
  basePoints: number;
  hp: number;
  maxHp: number;
  state: AnimalStateKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  claimed: boolean;
  killedZone: HitZone;
  killedDist: number;
  deathSide: number;
  killerName?: string;
}

export interface ChatEntry {
  id: string;
  senderId: string;
  senderName: string;
  color: string;
  text: string;
  timestamp: number;
  kind: 'chat' | 'system';
}

export interface MultiplayerSnapshot {
  status: 'offline' | 'connecting' | 'connected' | 'unavailable' | 'error';
  roomCode: string | null;
  selfId: string | null;
  playerName: string;
  players: RemotePlayerState[];
  chat: ChatEntry[];
  error: string | null;
}

export const HUNTER_COLORS = [
  '#f59e0b', // Amber blaze
  '#38bdf8', // Sky alpine
  '#34d399', // Pine emerald
  '#fb7185', // Briar rose
  '#a78bfa', // Ridge violet
  '#f97316', // Signal orange
  '#2dd4bf', // Creek teal
  '#facc15', // Meadow gold
];

// Client -> Server Messages
export type ClientMessage =
  | {
      type: 'room:join';
      roomCode: string;
      name: string;
      create?: boolean;
      timeOfDay?: TimeOfDay;
      mapId?: MapId;
    }
  | { type: 'room:leave' }
  | {
      type: 'player:state';
      location: PlayerLocation;
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      weapon: WeaponId;
      isCrouching: boolean;
      isMoving: boolean;
      isSprinting: boolean;
      isGrounded: boolean;
      score: number;
      harvests: number;
      fishCaught: number;
    }
  | {
      type: 'player:shot';
      weapon: WeaponId;
      ox: number;
      oy: number;
      oz: number;
      ex: number;
      ey: number;
      ez: number;
      spookRadius: number;
    }
  | { type: 'player:call'; x: number; z: number }
  | {
      type: 'player:fish_caught';
      speciesName: string;
      grade: TrophyGrade;
      weightKg: number;
    }
  | {
      type: 'animal:hit';
      animalId: string;
      hitZone: HitZone;
      damage: number;
      distanceMeters: number;
      shooterX: number;
      shooterZ: number;
    }
  | { type: 'animal:claim'; animalId: string }
  | { type: 'room:tod'; timeOfDay: TimeOfDay }
  | { type: 'room:map'; mapId: MapId }
  | { type: 'chat:send'; text: string };

// Server -> Client Messages
export type ServerMessage =
  | {
      type: 'room:joined';
      roomCode: string;
      selfId: string;
      mapId: MapId;
      timeOfDay: TimeOfDay;
      windSpeedMps: number;
      windAngleDeg: number;
      players: RemotePlayerState[];
      animals: SyncedAnimalSnapshot[];
      chat: ChatEntry[];
    }
  | { type: 'room:error'; message: string }
  | { type: 'player:joined'; player: RemotePlayerState }
  | { type: 'player:left'; playerId: string; name: string }
  | { type: 'player:state'; player: RemotePlayerState }
  | {
      type: 'player:shot';
      playerId: string;
      weapon: WeaponId;
      ox: number;
      oy: number;
      oz: number;
      ex: number;
      ey: number;
      ez: number;
    }
  | { type: 'player:call'; playerId: string; x: number; z: number }
  | { type: 'animals:sync'; animals: SyncedAnimalSnapshot[] }
  | { type: 'animal:spawned'; animal: SyncedAnimalSnapshot }
  | { type: 'animal:removed'; animalId: string }
  | {
      type: 'animal:hit';
      animalId: string;
      hp: number;
      state: AnimalStateKind;
    }
  | {
      type: 'animal:killed';
      animalId: string;
      killerId: string;
      killerName: string;
      hitZone: HitZone;
      distanceMeters: number;
      scoreAwarded: number;
      grade: TrophyGrade;
      deathSide: number;
    }
  | {
      type: 'animal:claimed';
      animalId: string;
      claimerId: string;
      claimerName: string;
      bonusScore: number;
    }
  | {
      type: 'player:damaged';
      targetId: string;
      damage: number;
      attackerSpecies: SpeciesId;
    }
  | { type: 'room:tod'; timeOfDay: TimeOfDay; changedBy: string }
  | { type: 'room:map'; mapId: MapId; changedBy: string; animals: SyncedAnimalSnapshot[] }
  | { type: 'chat:message'; entry: ChatEntry };

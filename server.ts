import crypto from 'crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  CAMP_SAFEZONE_CENTER,
  CAMP_SAFEZONE_RADIUS,
  PLAYABLE_RADIUS,
  PLAYER_OVERLOOK,
  WATER_LEVEL,
  creekCenterXAt,
  groundHeightAt,
  groundSlopeAt,
  isInCampSafezone,
  isRiverFrozen,
} from './src/game/terrain';
import type {
  HitZone,
  MapId,
  SpeciesId,
  TimeOfDay,
  TrophyGrade,
  WeaponId,
} from './src/game/types';
import {
  MAP_CONFIGS,
  SPECIES_META,
  VALID_MAP_IDS,
} from './src/game/worldCatalog';
import {
  HUNTER_COLORS,
  type AnimalStateKind,
  type ChatEntry,
  type ClientMessage,
  type PlayerLocation,
  type RemotePlayerState,
  type RoomSummary,
  type ServerMessage,
  type SyncedAnimalSnapshot,
} from './src/game/multiplayerTypes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOMS = 64;
const MAX_PLAYERS_PER_ROOM = 8;
const MAX_CHAT_HISTORY = 40;
const MAX_PAYLOAD_BYTES = 16 * 1024;
const VALID_WEAPONS = new Set<WeaponId>(['rifle', 'crossbow', 'blowgun', 'rod']);
const VALID_TOD = new Set<TimeOfDay>(['dawn', 'midday', 'dusk']);
const VALID_LOCATIONS = new Set<PlayerLocation>(['title', 'field', 'lodge']);
const VALID_ZONES = new Set<HitZone>(['vital', 'head', 'body']);

interface ServerAnimal {
  id: string;
  species: SpeciesId;
  speciesName: string;
  grade: TrophyGrade;
  trophyFactor: number;
  basePoints: number;
  hp: number;
  maxHp: number;
  state: AnimalStateKind;
  stateTimer: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetYaw: number;
  speed: number;
  attractX: number | null;
  attractZ: number | null;
  claimed: boolean;
  despawnTimer: number;
  killedZone: HitZone;
  killedDist: number;
  deathSide: number;
  killerName?: string;
  attackCooldown: number;
  targetPlayerId: string | null;
}

interface RoomClient {
  id: string;
  ws: WebSocket;
  state: RemotePlayerState;
  msgWindowStart: number;
  msgCount: number;
}

interface RoomState {
  code: string;
  mapId: MapId;
  timeOfDay: TimeOfDay;
  windSpeedMps: number;
  windAngleDeg: number;
  clients: Map<string, RoomClient>;
  animals: Map<string, ServerAnimal>;
  animalSeq: number;
  chat: ChatEntry[];
  respawnTimers: Set<NodeJS.Timeout>;
  colorCursor: number;
}

const rooms = new Map<string, RoomState>();

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeText(input: unknown, maxLen: number, fallback = ''): string {
  if (typeof input !== 'string') return fallback;
  // Strip control characters and collapse excessive whitespace
  const cleaned = input.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function sanitizeRoomCode(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!rooms.has(code)) return code;
  }
  return `V${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

function toAnimalSnapshot(a: ServerAnimal): SyncedAnimalSnapshot {
  return {
    id: a.id,
    species: a.species,
    speciesName: a.speciesName,
    grade: a.grade,
    trophyFactor: a.trophyFactor,
    basePoints: a.basePoints,
    hp: a.hp,
    maxHp: a.maxHp,
    state: a.state,
    x: Number(a.x.toFixed(2)),
    y: Number(a.y.toFixed(2)),
    z: Number(a.z.toFixed(2)),
    yaw: Number(a.yaw.toFixed(3)),
    speed: Number(a.speed.toFixed(2)),
    claimed: a.claimed,
    killedZone: a.killedZone,
    killedDist: a.killedDist,
    deathSide: a.deathSide,
    killerName: a.killerName,
  };
}

function spawnServerAnimal(
  room: RoomState,
  species: SpeciesId,
  initialSpread: boolean,
): ServerAnimal {
  const meta = SPECIES_META[species];
  const id = `mp_animal_${++room.animalSeq}`;

  const roll = Math.random();
  let grade: TrophyGrade = 'Bronze';
  let trophyFactor = 0.94 + Math.random() * 0.08;
  if (roll > 0.9) {
    grade = 'Diamond';
    trophyFactor = 1.15 + Math.random() * 0.08;
  } else if (roll > 0.68) {
    grade = 'Gold';
    trophyFactor = 1.07 + Math.random() * 0.07;
  } else if (roll > 0.35) {
    grade = 'Silver';
    trophyFactor = 1.0 + Math.random() * 0.06;
  }

  let sx = PLAYER_OVERLOOK.x + 28;
  let sz = PLAYER_OVERLOOK.z - 42;
  let sy = Math.max(WATER_LEVEL + 0.6, groundHeightAt(sx, sz, room.mapId));
  for (let attempt = 0; attempt < 80; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const minDist = initialSpread ? 28 : 50;
    const dist = minDist + Math.random() * (PLAYABLE_RADIUS - minDist - 10);
    const candX = Math.cos(ang) * dist;
    const candZ = Math.sin(ang) * dist;
    if (Math.abs(candX - creekCenterXAt(candZ)) < 12) continue;
    if (isInCampSafezone(candX, candZ, 8)) continue;
    const h = groundHeightAt(candX, candZ, room.mapId);
    const slope = groundSlopeAt(candX, candZ, room.mapId);
    if (h > WATER_LEVEL + 0.55 && h < 16 && slope < 0.24) {
      sx = candX;
      sz = candZ;
      sy = h;
      break;
    }
  }

  const yaw = Math.random() * Math.PI * 2;
  const animal: ServerAnimal = {
    id,
    species,
    speciesName: meta.name,
    grade,
    trophyFactor,
    basePoints: Math.round(
      meta.basePoints *
        (grade === 'Diamond'
          ? 1.8
          : grade === 'Gold'
            ? 1.4
            : grade === 'Silver'
              ? 1.15
              : 1.0),
    ),
    hp: meta.maxHp,
    maxHp: meta.maxHp,
    state: Math.random() > 0.45 ? 'grazing' : 'wandering',
    stateTimer: 3 + Math.random() * 6,
    x: sx,
    y: sy,
    z: sz,
    yaw,
    targetYaw: yaw,
    speed: 0,
    attractX: null,
    attractZ: null,
    claimed: false,
    despawnTimer: 0,
    killedZone: 'body',
    killedDist: 0,
    deathSide: 1,
    attackCooldown: 0,
    targetPlayerId: null,
  };
  room.animals.set(id, animal);
  return animal;
}

function populateRoomWildlife(room: RoomState): void {
  for (const timer of room.respawnTimers) {
    clearTimeout(timer);
  }
  room.respawnTimers.clear();
  room.animals.clear();
  const roster = MAP_CONFIGS[room.mapId].roster;
  for (const species of roster) {
    spawnServerAnimal(room, species, true);
  }
}

function getOrCreateRoom(
  code: string,
  initialTod: TimeOfDay = 'dawn',
  initialMap: MapId = 'timberline',
): RoomState | null {
  const existing = rooms.get(code);
  if (existing) return existing;
  if (rooms.size >= MAX_ROOMS) return null;

  const room: RoomState = {
    code,
    mapId: initialMap,
    timeOfDay: initialTod,
    windSpeedMps: Number((1.2 + Math.random() * 3.6).toFixed(1)),
    windAngleDeg: Math.floor(Math.random() * 360),
    clients: new Map(),
    animals: new Map(),
    animalSeq: 0,
    chat: [],
    respawnTimers: new Set(),
    colorCursor: 0,
  };

  populateRoomWildlife(room);
  rooms.set(code, room);
  return room;
}

function sendMsg(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(room: RoomState, msg: ServerMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const [id, client] of room.clients.entries()) {
    if (excludeId && id === excludeId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function pushSystemMessage(room: RoomState, text: string): void {
  const entry: ChatEntry = {
    id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: 'system',
    senderName: 'Camp',
    color: '#94a39b',
    text: text.slice(0, 180),
    timestamp: Date.now(),
    kind: 'system',
  };
  room.chat = [...room.chat.slice(-(MAX_CHAT_HISTORY - 1)), entry];
  broadcast(room, { type: 'chat:message', entry });
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function tickRoomWildlife(room: RoomState, dt: number): void {
  const fieldPlayers = Array.from(room.clients.values()).filter(
    (c) => c.state.location === 'field',
  );

  for (const [id, a] of room.animals.entries()) {
    const meta = SPECIES_META[a.species];

    if (a.state === 'downed') {
      a.despawnTimer -= dt;
      if (a.speed > 0.04) {
        const step = a.speed * dt;
        a.x += Math.sin(a.yaw) * step;
        a.z += Math.cos(a.yaw) * step;
        a.y = groundHeightAt(a.x, a.z, room.mapId);
        a.speed = damp(a.speed, 0, 5.5, dt);
      }
      if (a.despawnTimer <= 0) {
        room.animals.delete(id);
        broadcast(room, { type: 'animal:removed', animalId: id });
      }
      continue;
    }

    // Check closest player in the valley for spook / bear aggro detection
    let closestDist = Infinity;
    let closestPlayer: RoomClient | null = null;
    for (const c of fieldPlayers) {
      if (isInCampSafezone(c.state.x, c.state.z)) continue;
      const d = Math.hypot(a.x - c.state.x, a.z - c.state.z);
      const noiseRadius = c.state.isCrouching
        ? 11
        : c.state.isSprinting
          ? 34
          : c.state.isMoving
            ? 20
            : 8;
      const detectRadius =
        a.species === 'bear'
          ? Math.max(
              5.0,
              c.state.isCrouching
                ? 10
                : c.state.isSprinting
                  ? 18
                  : c.state.isMoving
                    ? 14
                    : 9,
            )
          : noiseRadius;
      if (d < detectRadius && d < closestDist) {
        closestDist = d;
        closestPlayer = c;
      }
    }

    if (a.attackCooldown > 0) {
      a.attackCooldown = Math.max(0, a.attackCooldown - dt);
    }

    if (closestPlayer) {
      if (a.species === 'bear') {
        a.state = 'chasing';
        a.stateTimer = 11;
        a.targetPlayerId = closestPlayer.id;
        a.attractX = null;
        a.attractZ = null;
      } else if (a.state !== 'fleeing') {
        a.state = 'fleeing';
        a.stateTimer = 7 + Math.random() * 4;
        a.attractX = null;
        a.attractZ = null;
      }
    }

    a.stateTimer -= dt;

    if (a.state === 'chasing' && a.species === 'bear') {
      let target: RoomClient | null =
        (a.targetPlayerId
          ? fieldPlayers.find((c) => c.id === a.targetPlayerId)
          : null) || null;
      if (!target && fieldPlayers.length > 0) {
        let minD = Infinity;
        for (const c of fieldPlayers) {
          if (isInCampSafezone(c.state.x, c.state.z)) continue;
          const d = Math.hypot(a.x - c.state.x, a.z - c.state.z);
          if (d < minD) {
            minD = d;
            target = c;
          }
        }
        a.targetPlayerId = target?.id ?? null;
      }
      if (!target || isInCampSafezone(target.state.x, target.state.z)) {
        a.state = 'wandering';
        a.stateTimer = 5;
        a.targetPlayerId = null;
        a.targetYaw = Math.atan2(
          a.x - CAMP_SAFEZONE_CENTER.x,
          a.z - CAMP_SAFEZONE_CENTER.z,
        );
      } else {
        const dx = target.state.x - a.x;
        const dz = target.state.z - a.z;
        const distToTarget = Math.hypot(dx, dz);
        const vertDist = Math.abs(target.state.y - a.y);
        a.targetYaw = Math.atan2(dx, dz);

        if (distToTarget <= 5.0 && vertDist <= 3.2) {
          a.speed = damp(a.speed, 0, 10, dt);
          if (a.attackCooldown <= 0) {
            a.attackCooldown = 1.05;
            if (target.ws.readyState === WebSocket.OPEN) {
              sendMsg(target.ws, {
                type: 'player:damaged',
                targetId: target.id,
                damage: 5,
                attackerSpecies: 'bear',
              });
            }
          }
        } else {
          a.speed = damp(a.speed, 7.6, 6, dt);
        }

        if (a.stateTimer <= 0 && distToTarget > 34) {
          a.state = 'wandering';
          a.stateTimer = 5;
          a.targetPlayerId = null;
        }
      }
    } else if (a.state === 'fleeing') {
      let threatX = a.x;
      let threatZ = a.z;
      let minD = Infinity;
      for (const c of fieldPlayers) {
        const d = Math.hypot(a.x - c.state.x, a.z - c.state.z);
        if (d < minD) {
          minD = d;
          threatX = c.state.x;
          threatZ = c.state.z;
        }
      }
      if (minD < Infinity) {
        a.targetYaw = Math.atan2(a.x - threatX, a.z - threatZ);
      }
      a.speed = damp(a.speed, meta.fleeSpeed, 6, dt);
      if (a.stateTimer <= 0 && minD > 42) {
        a.state = 'grazing';
        a.stateTimer = 4 + Math.random() * 5;
      }
    } else if (a.state === 'attracted' && a.attractX !== null && a.attractZ !== null) {
      const dx = a.attractX - a.x;
      const dz = a.attractZ - a.z;
      if (Math.hypot(dx, dz) < 16 || a.stateTimer <= 0) {
        a.state = 'alert';
        a.stateTimer = 4;
        a.attractX = null;
        a.attractZ = null;
      } else {
        a.targetYaw = Math.atan2(dx, dz);
        a.speed = damp(a.speed, meta.walkSpeed * 1.15, 5, dt);
      }
    } else if (a.state === 'alert') {
      a.speed = damp(a.speed, 0, 8, dt);
      if (a.stateTimer <= 0) {
        a.state = 'wandering';
        a.stateTimer = 5 + Math.random() * 6;
        a.targetYaw += (Math.random() - 0.5) * 2.2;
      }
    } else if (a.state === 'wandering') {
      a.speed = damp(a.speed, meta.walkSpeed, 4, dt);
      if (a.stateTimer <= 0) {
        a.state = 'grazing';
        a.stateTimer = 4 + Math.random() * 6;
      }
    } else {
      a.speed = damp(a.speed, 0, 6, dt);
      if (a.stateTimer <= 0) {
        a.state = 'wandering';
        a.stateTimer = 5 + Math.random() * 7;
        a.targetYaw = a.yaw + (Math.random() - 0.5) * 2.5;
      }
    }

    if (Math.hypot(a.x, a.z) > PLAYABLE_RADIUS - 10) {
      a.targetYaw = Math.atan2(-a.x, -a.z);
    }

    let diff = a.targetYaw - a.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    a.yaw +=
      diff *
      Math.min(
        1,
        dt * (a.state === 'fleeing' || a.state === 'chasing' ? 5.8 : 2.6),
      );

    if (a.speed > 0.05) {
      const step = a.speed * dt;
      const nx = a.x + Math.sin(a.yaw) * step;
      const nz = a.z + Math.cos(a.yaw) * step;
      const frozen = isRiverFrozen(room.mapId);
      const rawNy = groundHeightAt(nx, nz, room.mapId);
      const ny = frozen ? Math.max(WATER_LEVEL, rawNy) : rawNy;
      if (isInCampSafezone(nx, nz, 1.0)) {
        const outDx = a.x - CAMP_SAFEZONE_CENTER.x;
        const outDz = a.z - CAMP_SAFEZONE_CENTER.z;
        const outLen = Math.hypot(outDx, outDz) || 1;
        a.targetYaw = Math.atan2(outDx, outDz);
        if (outLen < CAMP_SAFEZONE_RADIUS + 1.0) {
          a.x = CAMP_SAFEZONE_CENTER.x + (outDx / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
          a.z = CAMP_SAFEZONE_CENTER.z + (outDz / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
          const py = groundHeightAt(a.x, a.z, room.mapId);
          a.y = frozen ? Math.max(WATER_LEVEL, py) : py;
        }
      } else if (!frozen && rawNy < WATER_LEVEL - 0.05) {
        a.targetYaw += 1.4;
      } else {
        a.x = nx;
        a.y = ny;
        a.z = nz;
      }
    } else if (isInCampSafezone(a.x, a.z, 0.8)) {
      const frozen = isRiverFrozen(room.mapId);
      const outDx = a.x - CAMP_SAFEZONE_CENTER.x;
      const outDz = a.z - CAMP_SAFEZONE_CENTER.z;
      const outLen = Math.hypot(outDx, outDz) || 1;
      a.x = CAMP_SAFEZONE_CENTER.x + (outDx / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
      a.z = CAMP_SAFEZONE_CENTER.z + (outDz / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
      const py = groundHeightAt(a.x, a.z, room.mapId);
      a.y = frozen ? Math.max(WATER_LEVEL, py) : py;
    } else {
      const frozen = isRiverFrozen(room.mapId);
      const py = groundHeightAt(a.x, a.z, room.mapId);
      a.y = frozen ? Math.max(WATER_LEVEL, py) : py;
    }
  }
}

function removeClientFromRoom(room: RoomState | null, clientId: string): void {
  if (!room) return;
  const client = room.clients.get(clientId);
  if (!client) return;
  room.clients.delete(clientId);
  broadcast(room, {
    type: 'player:left',
    playerId: clientId,
    name: client.state.name,
  });
  pushSystemMessage(room, `${client.state.name} left the valley.`);
  if (room.clients.size === 0 && room.code !== 'PUBLIC') {
    for (const timer of room.respawnTimers) {
      clearTimeout(timer);
    }
    room.respawnTimers.clear();
    rooms.delete(room.code);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.get('/api/multiplayer/rooms', (_req, res) => {
    const list: RoomSummary[] = Array.from(rooms.values())
      .filter((r) => r.clients.size > 0 || r.code === 'PUBLIC')
      .map((r) => ({
        roomCode: r.code,
        playerCount: r.clients.size,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        timeOfDay: r.timeOfDay,
        mapId: r.mapId,
      }))
      .sort((a, b) => b.playerCount - a.playerCount);

    if (!list.some((r) => r.roomCode === 'PUBLIC')) {
      list.unshift({
        roomCode: 'PUBLIC',
        playerCount: 0,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        timeOfDay: 'dawn',
        mapId: 'timberline',
      });
    }
    res.json({ rooms: list.slice(0, 12) });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: MAX_PAYLOAD_BYTES,
  });

  // Authoritative wildlife simulation & snapshot broadcast (6 Hz)
  let lastTick = Date.now();
  const simInterval = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.25, (now - lastTick) / 1000);
    lastTick = now;

    for (const room of rooms.values()) {
      if (room.clients.size === 0) continue;
      tickRoomWildlife(room, dt);
      const snapshot = Array.from(room.animals.values()).map(toAnimalSnapshot);
      broadcast(room, { type: 'animals:sync', animals: snapshot });
    }
  }, 160);
  simInterval.unref?.();

  // Keep idle WebSocket connections alive behind reverse proxies (25s ping/pong)
  const aliveSockets = new WeakMap<WebSocket, boolean>();
  const pingInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (aliveSockets.get(client) === false) {
        client.terminate();
        continue;
      }
      aliveSockets.set(client, false);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
  }, 25_000);
  pingInterval.unref?.();

  wss.on('connection', (ws) => {
    aliveSockets.set(ws, true);
    ws.on('pong', () => {
      aliveSockets.set(ws, true);
    });

    const clientId = `h_${crypto.randomBytes(6).toString('hex')}`;
    let activeRoom: RoomState | null = null;
    let clientRecord: RoomClient | null = null;
    let lastMsgTime = Date.now();
    let msgBurst = 0;

    ws.on('message', (rawData) => {
      // Basic per-socket rate limit (max 65 msgs/sec)
      const now = Date.now();
      if (now - lastMsgTime > 1000) {
        lastMsgTime = now;
        msgBurst = 0;
      }
      msgBurst++;
      if (msgBurst > 65) return;

      let msg: ClientMessage;
      try {
        const str =
          typeof rawData === 'string'
            ? rawData
            : Buffer.isBuffer(rawData)
              ? rawData.toString('utf8')
              : '';
        if (!str || str.length > MAX_PAYLOAD_BYTES) return;
        const parsed = JSON.parse(str);
        if (!parsed || typeof parsed !== 'object' || typeof parsed.type !== 'string') {
          return;
        }
        msg = parsed as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:join') {
        if (activeRoom) {
          removeClientFromRoom(activeRoom, clientId);
          activeRoom = null;
          clientRecord = null;
        }

        const requestedCode = msg.create
          ? generateRoomCode()
          : sanitizeRoomCode(msg.roomCode) || 'PUBLIC';
        const initialTod = VALID_TOD.has(msg.timeOfDay as TimeOfDay)
          ? (msg.timeOfDay as TimeOfDay)
          : 'dawn';
        const initialMap = VALID_MAP_IDS.has(msg.mapId as MapId)
          ? (msg.mapId as MapId)
          : 'timberline';
        const room = getOrCreateRoom(requestedCode, initialTod, initialMap);
        if (!room) {
          sendMsg(ws, {
            type: 'room:error',
            message: 'Server room limit reached. Try joining an existing room.',
          });
          return;
        }
        if (room.clients.size >= MAX_PLAYERS_PER_ROOM) {
          sendMsg(ws, {
            type: 'room:error',
            message: `Room ${room.code} is full (${MAX_PLAYERS_PER_ROOM}/${MAX_PLAYERS_PER_ROOM}).`,
          });
          return;
        }
        // If joining an empty PUBLIC room, align its initial map/time with the first hunter
        if (room.code === 'PUBLIC' && room.clients.size === 0) {
          let changed = false;
          if (VALID_MAP_IDS.has(msg.mapId as MapId) && room.mapId !== msg.mapId) {
            room.mapId = msg.mapId as MapId;
            changed = true;
          }
          if (VALID_TOD.has(msg.timeOfDay as TimeOfDay)) {
            room.timeOfDay = msg.timeOfDay as TimeOfDay;
          }
          if (changed) {
            populateRoomWildlife(room);
          }
        }

        const name = sanitizeText(msg.name, 20, `Hunter ${room.clients.size + 1}`);
        const color = HUNTER_COLORS[room.colorCursor % HUNTER_COLORS.length];
        room.colorCursor++;

        const startX = PLAYER_OVERLOOK.x + (Math.random() - 0.5) * 3;
        const startZ = PLAYER_OVERLOOK.z + (Math.random() - 0.5) * 3;
        const startY = groundHeightAt(startX, startZ, room.mapId);

        const state: RemotePlayerState = {
          id: clientId,
          name,
          color,
          location: 'field',
          x: startX,
          y: startY,
          z: startZ,
          yaw: 1.12,
          pitch: -0.04,
          weapon: 'rifle',
          isCrouching: false,
          isMoving: false,
          isSprinting: false,
          isGrounded: true,
          score: 0,
          harvests: 0,
          fishCaught: 0,
        };

        clientRecord = {
          id: clientId,
          ws,
          state,
          msgWindowStart: now,
          msgCount: 0,
        };
        activeRoom = room;
        room.clients.set(clientId, clientRecord);

        sendMsg(ws, {
          type: 'room:joined',
          roomCode: room.code,
          selfId: clientId,
          mapId: room.mapId,
          timeOfDay: room.timeOfDay,
          windSpeedMps: room.windSpeedMps,
          windAngleDeg: room.windAngleDeg,
          players: Array.from(room.clients.values()).map((c) => c.state),
          animals: Array.from(room.animals.values()).map(toAnimalSnapshot),
          chat: room.chat,
        });

        broadcast(room, { type: 'player:joined', player: state }, clientId);
        pushSystemMessage(room, `${name} joined ${room.code}.`);
        return;
      }

      if (!activeRoom || !clientRecord) return;

      if (msg.type === 'room:leave') {
        removeClientFromRoom(activeRoom, clientId);
        activeRoom = null;
        clientRecord = null;
        return;
      }

      if (msg.type === 'player:state') {
        const s = clientRecord.state;
        if (VALID_LOCATIONS.has(msg.location)) s.location = msg.location;
        s.x = clamp(Number(msg.x), -PLAYABLE_RADIUS, PLAYABLE_RADIUS);
        s.y = clamp(Number(msg.y), -12, 60);
        s.z = clamp(Number(msg.z), -PLAYABLE_RADIUS, PLAYABLE_RADIUS);
        s.yaw = clamp(Number(msg.yaw), -Math.PI * 8, Math.PI * 8);
        s.pitch = clamp(Number(msg.pitch), -1.5, 1.5);
        if (VALID_WEAPONS.has(msg.weapon)) s.weapon = msg.weapon;
        s.isCrouching = Boolean(msg.isCrouching);
        s.isMoving = Boolean(msg.isMoving);
        s.isSprinting = Boolean(msg.isSprinting);
        s.isGrounded = Boolean(msg.isGrounded);
        s.score = Math.max(0, Math.min(1_000_000, Math.floor(Number(msg.score) || 0)));
        s.harvests = Math.max(0, Math.min(10_000, Math.floor(Number(msg.harvests) || 0)));
        s.fishCaught = Math.max(0, Math.min(10_000, Math.floor(Number(msg.fishCaught) || 0)));

        broadcast(activeRoom, { type: 'player:state', player: s }, clientId);
        return;
      }

      if (msg.type === 'player:shot') {
        const weapon: WeaponId = VALID_WEAPONS.has(msg.weapon) ? msg.weapon : 'rifle';
        const ox = clamp(Number(msg.ox), -PLAYABLE_RADIUS - 5, PLAYABLE_RADIUS + 5);
        const oy = clamp(Number(msg.oy), -15, 70);
        const oz = clamp(Number(msg.oz), -PLAYABLE_RADIUS - 5, PLAYABLE_RADIUS + 5);
        const ex = clamp(Number(msg.ex), -300, 300);
        const ey = clamp(Number(msg.ey), -40, 120);
        const ez = clamp(Number(msg.ez), -300, 300);
        const spookRadius = clamp(Number(msg.spookRadius), 0, 120);

        for (const a of activeRoom.animals.values()) {
          if (a.state === 'downed') continue;
          const distShot = Math.hypot(a.x - ox, a.z - oz);
          if (distShot < spookRadius) {
            if (a.species === 'bear') {
              if (distShot < 26) {
                a.state = 'chasing';
                a.stateTimer = 12;
                a.targetPlayerId = clientId;
              } else if (a.state !== 'chasing') {
                a.state = 'alert';
                a.stateTimer = 4;
              }
            } else {
              a.state = 'fleeing';
              a.stateTimer = 7 + Math.random() * 5;
            }
            a.attractX = null;
            a.attractZ = null;
          }
        }

        broadcast(
          activeRoom,
          {
            type: 'player:shot',
            playerId: clientId,
            weapon,
            ox,
            oy,
            oz,
            ex,
            ey,
            ez,
          },
          clientId,
        );
        return;
      }

      if (msg.type === 'player:call') {
        const cx = clamp(Number(msg.x), -PLAYABLE_RADIUS, PLAYABLE_RADIUS);
        const cz = clamp(Number(msg.z), -PLAYABLE_RADIUS, PLAYABLE_RADIUS);
        for (const a of activeRoom.animals.values()) {
          if (a.state === 'downed' || a.state === 'fleeing' || a.state === 'chasing') continue;
          const dist = Math.hypot(a.x - cx, a.z - cz);
          if (dist < 95 && dist > 14) {
            a.state = 'attracted';
            a.stateTimer = 9 + Math.random() * 4;
            a.attractX = cx;
            a.attractZ = cz;
          }
        }
        broadcast(activeRoom, { type: 'player:call', playerId: clientId, x: cx, z: cz }, clientId);
        return;
      }

      if (msg.type === 'player:fish_caught') {
        const sp = sanitizeText(msg.speciesName, 36, 'Creek Trout');
        const wt = clamp(Number(msg.weightKg), 0.1, 30).toFixed(2);
        pushSystemMessage(
          activeRoom,
          `${clientRecord.state.name} landed a ${msg.grade} ${sp} (${wt} kg).`,
        );
        return;
      }

      if (msg.type === 'animal:hit') {
        const animal = activeRoom.animals.get(msg.animalId);
        if (!animal || animal.state === 'downed') return;

        const hitZone: HitZone = VALID_ZONES.has(msg.hitZone) ? msg.hitZone : 'body';
        const dmg = clamp(Math.round(Number(msg.damage) || 0), 1, 220);
        const distM = clamp(Math.round(Number(msg.distanceMeters) || 1), 1, 350);
        const sx = clamp(Number(msg.shooterX), -PLAYABLE_RADIUS, PLAYABLE_RADIUS);
        const sz = clamp(Number(msg.shooterZ), -PLAYABLE_RADIUS, PLAYABLE_RADIUS);

        animal.hp = Math.max(0, animal.hp - dmg);

        if (animal.hp <= 0) {
          animal.state = 'downed';
          animal.killedZone = hitZone;
          animal.killedDist = distM;
          animal.despawnTimer = 45;
          animal.killerName = clientRecord.state.name;

          const toAX = animal.x - sx;
          const toAZ = animal.z - sz;
          const fwdX = Math.sin(animal.yaw);
          const fwdZ = Math.cos(animal.yaw);
          animal.deathSide = fwdX * toAZ - fwdZ * toAX >= 0 ? 1 : -1;
          animal.speed = Math.min(animal.speed * 0.72, 6.0);

          const zoneMult = hitZone === 'vital' ? 1.5 : hitZone === 'head' ? 1.35 : 1.0;
          const distBonus = Math.min(180, Math.round(distM * 1.1));
          const awarded = Math.round(animal.basePoints * zoneMult + distBonus);

          clientRecord.state.harvests += 1;
          clientRecord.state.score += awarded;

          broadcast(activeRoom, {
            type: 'animal:killed',
            animalId: animal.id,
            killerId: clientId,
            killerName: clientRecord.state.name,
            hitZone,
            distanceMeters: distM,
            scoreAwarded: awarded,
            grade: animal.grade,
            deathSide: animal.deathSide,
          });
          broadcast(activeRoom, { type: 'player:state', player: clientRecord.state });
          pushSystemMessage(
            activeRoom,
            `${clientRecord.state.name} harvested a ${animal.grade} ${animal.speciesName} (${distM} m, ${hitZone}).`,
          );

          const roomRef = activeRoom;
          const timer = setTimeout(() => {
            roomRef.respawnTimers.delete(timer);
            if (!rooms.has(roomRef.code) || roomRef.clients.size === 0) return;
            const pool = MAP_CONFIGS[roomRef.mapId].respawnPool;
            const next = spawnServerAnimal(
              roomRef,
              pool[Math.floor(Math.random() * pool.length)],
              false,
            );
            broadcast(roomRef, {
              type: 'animal:spawned',
              animal: toAnimalSnapshot(next),
            });
          }, 3800);
          roomRef.respawnTimers.add(timer);
        } else {
          if (animal.species === 'bear') {
            animal.state = 'chasing';
            animal.stateTimer = 16;
            animal.targetPlayerId = clientId;
          } else {
            animal.state = 'fleeing';
            animal.stateTimer = 9;
          }
          animal.attractX = null;
          animal.attractZ = null;
          broadcast(activeRoom, {
            type: 'animal:hit',
            animalId: animal.id,
            hp: animal.hp,
            state: animal.state,
          });
        }
        return;
      }

      if (msg.type === 'animal:claim') {
        const animal = activeRoom.animals.get(msg.animalId);
        if (!animal || animal.state !== 'downed' || animal.claimed) return;
        animal.claimed = true;
        animal.despawnTimer = 1.4;
        const bonus = Math.round(animal.basePoints * 0.5);
        clientRecord.state.score += bonus;
        broadcast(activeRoom, {
          type: 'animal:claimed',
          animalId: animal.id,
          claimerId: clientId,
          claimerName: clientRecord.state.name,
          bonusScore: bonus,
        });
        broadcast(activeRoom, { type: 'player:state', player: clientRecord.state });
        pushSystemMessage(
          activeRoom,
          `${clientRecord.state.name} claimed a ${animal.grade} ${animal.speciesName}.`,
        );
        return;
      }

      if (msg.type === 'room:tod') {
        if (!VALID_TOD.has(msg.timeOfDay)) return;
        activeRoom.timeOfDay = msg.timeOfDay;
        broadcast(activeRoom, {
          type: 'room:tod',
          timeOfDay: msg.timeOfDay,
          changedBy: clientRecord.state.name,
        });
        pushSystemMessage(
          activeRoom,
          `${clientRecord.state.name} set valley light to ${msg.timeOfDay}.`,
        );
        return;
      }

      if (msg.type === 'room:map') {
        if (!VALID_MAP_IDS.has(msg.mapId)) return;
        activeRoom.mapId = msg.mapId;
        for (const rec of activeRoom.clients.values()) {
          if (rec.state.location === 'field') {
            rec.state.x = PLAYER_OVERLOOK.x;
            rec.state.z = PLAYER_OVERLOOK.z;
            const py = groundHeightAt(PLAYER_OVERLOOK.x, PLAYER_OVERLOOK.z, msg.mapId);
            rec.state.y = isRiverFrozen(msg.mapId) ? Math.max(WATER_LEVEL, py) : py;
            rec.state.yaw = 1.12;
            rec.state.pitch = -0.04;
            rec.state.isMoving = false;
            rec.state.isSprinting = false;
            rec.state.isGrounded = true;
            broadcast(activeRoom, { type: 'player:state', player: rec.state });
          }
        }
        populateRoomWildlife(activeRoom);
        const snapshot = Array.from(activeRoom.animals.values()).map(toAnimalSnapshot);
        broadcast(activeRoom, {
          type: 'room:map',
          mapId: msg.mapId,
          changedBy: clientRecord.state.name,
          animals: snapshot,
        });
        pushSystemMessage(
          activeRoom,
          `${clientRecord.state.name} traveled to ${MAP_CONFIGS[msg.mapId].name}.`,
        );
        return;
      }

      if (msg.type === 'chat:send') {
        const text = sanitizeText(msg.text, 160);
        if (!text) return;
        const entry: ChatEntry = {
          id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: clientId,
          senderName: clientRecord.state.name,
          color: clientRecord.state.color,
          text,
          timestamp: Date.now(),
          kind: 'chat',
        };
        activeRoom.chat = [...activeRoom.chat.slice(-(MAX_CHAT_HISTORY - 1)), entry];
        broadcast(activeRoom, { type: 'chat:message', entry });
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(activeRoom, clientId);
      activeRoom = null;
      clientRecord = null;
    });

    ws.on('error', () => {
      removeClientFromRoom(activeRoom, clientId);
      activeRoom = null;
      clientRecord = null;
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Timberline server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Timberline server:', err);
  process.exit(1);
});

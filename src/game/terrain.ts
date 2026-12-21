import * as THREE from 'three';
import type { MapId } from './types';
import { MAP_CONFIGS } from './worldCatalog';

export const WORLD_RADIUS = 265;
export const PLAYABLE_RADIUS = 205;
export const WATER_LEVEL = -1.65;

let activeMapId: MapId = 'timberline';

export function setActiveMapId(mapId: MapId): void {
  activeMapId = mapId;
}

export function getActiveMapId(): MapId {
  return activeMapId;
}

export function isRiverFrozen(mapId: MapId = activeMapId): boolean {
  return mapId === 'frostpeak';
}

// Deterministic hash-based value noise for crisp organic terrain
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.48;
  }
  return value;
}

export const PLAYER_OVERLOOK = { x: 26, z: 16 };

export const CAMP_SAFEZONE_CENTER = { x: 24.0, z: 13.0 };
export const CAMP_SAFEZONE_RADIUS = 13.5;

export function isInCampSafezone(x: number, z: number, padding = 0): boolean {
  const r = CAMP_SAFEZONE_RADIUS + padding;
  const dx = x - CAMP_SAFEZONE_CENTER.x;
  const dz = z - CAMP_SAFEZONE_CENTER.z;
  return dx * dx + dz * dz <= r * r;
}

export function creekCenterXAt(z: number): number {
  return Math.sin(z * 0.032) * 24 + Math.cos(z * 0.014) * 12 - 18;
}

/**
 * Continuous procedural reserve heightfield per map.
 * Keeps PLAYER_OVERLOOK dry/flat and preserves the creek corridor for bridges & fishing.
 */
export function groundHeightAt(x: number, z: number, mapId: MapId = activeMapId): number {
  const dist = Math.hypot(x, z);
  let h = 0;

  if (mapId === 'frostpeak') {
    // High-altitude glacial bowls & sharper rocky ridges
    h = fbm(x * 0.018 + 9.4, z * 0.018 - 6.1, 4) * 7.6 + 0.9;
    h += fbm(x * 0.052 + 2.3, z * 0.052 - 1.9, 2) * 1.45;
  } else if (mapId === 'redrock') {
    // Stepped desert mesas & wide ochre canyon floor
    const base = fbm(x * 0.014 - 7.5, z * 0.014 + 5.2, 4) * 6.4;
    const raw = base + 0.6;
    // Softly terrace mesa benches
    const step = 3.2;
    const tiered = Math.floor(raw / step) * step + Math.pow((raw - Math.floor(raw / step) * step) / step, 0.38) * step;
    h = THREE.MathUtils.lerp(raw, tiered, 0.68);
    h += fbm(x * 0.048 + 4.1, z * 0.048 - 2.2, 2) * 0.72;
  } else if (mapId === 'golden_basin') {
    // Wide gentle autumn wetland basin with rolling birch hills
    h = fbm(x * 0.012 - 3.6, z * 0.012 + 8.9, 4) * 4.4 - 0.15;
    h += fbm(x * 0.042 - 4.4, z * 0.042 + 1.7, 2) * 0.85;
  } else {
    // Classic Timberline Valley
    h = fbm(x * 0.015 + 4.2, z * 0.015 - 2.7, 4) * 5.8;
    h += fbm(x * 0.045 - 1.1, z * 0.045 + 3.4, 2) * 1.1;
  }

  // Winding creek trough running through the valley
  const creekCenterX = creekCenterXAt(z);
  const distToCreek = Math.abs(x - creekCenterX);
  const creekHalfW = mapId === 'redrock' ? 16 : mapId === 'golden_basin' ? 20 : 18;
  if (distToCreek < creekHalfW) {
    const creekFactor = 1 - THREE.MathUtils.smoothstep(distToCreek, 3.5, creekHalfW);
    h -= creekFactor * (mapId === 'frostpeak' ? 4.2 : 3.4);
  }

  // Flatten player spawn overlook & outfitter camp on dry high ground east of the creek
  const spawnDist = Math.hypot(x - PLAYER_OVERLOOK.x, z - PLAYER_OVERLOOK.z);
  const spawnBlend = THREE.MathUtils.smoothstep(spawnDist, 10.5, 24);
  h = THREE.MathUtils.lerp(1.6, h, spawnBlend);

  // Rising perimeter walls beyond playable radius
  if (dist > 170) {
    const rimT = THREE.MathUtils.smoothstep(dist, 170, WORLD_RADIUS);
    const seedOff =
      mapId === 'frostpeak' ? 11.2 : mapId === 'redrock' ? -8.7 : mapId === 'golden_basin' ? 4.9 : 0;
    const ridgeNoise =
      0.75 + 0.45 * valueNoise(x * 0.035 + seedOff, z * 0.035 - seedOff);
    if (mapId === 'redrock') {
      // Dramatic flat-topped red canyon rim cliffs
      const cliff = Math.min(1, rimT * 1.35);
      h += Math.pow(cliff, 1.35) * 38 * ridgeNoise;
    } else if (mapId === 'frostpeak') {
      h += rimT * rimT * 44 * ridgeNoise;
    } else if (mapId === 'golden_basin') {
      h += rimT * rimT * 26 * ridgeNoise;
    } else {
      h += rimT * rimT * 34 * ridgeNoise;
    }
  }

  return h;
}

export function groundNormalAt(
  x: number,
  z: number,
  out = new THREE.Vector3(),
  mapId: MapId = activeMapId,
): THREE.Vector3 {
  const eps = 0.5;
  const hL = groundHeightAt(x - eps, z, mapId);
  const hR = groundHeightAt(x + eps, z, mapId);
  const hD = groundHeightAt(x, z - eps, mapId);
  const hU = groundHeightAt(x, z + eps, mapId);
  out.set(hL - hR, 2 * eps, hD - hU).normalize();
  return out;
}

export function groundSlopeAt(
  x: number,
  z: number,
  mapId: MapId = activeMapId,
): number {
  const n = groundNormalAt(x, z, _tmpNormal, mapId);
  return 1 - n.y;
}

const _tmpNormal = new THREE.Vector3();

/**
 * Generates procedural tileable ground texture on an HTMLCanvasElement.
 */
export function createGroundTextures(
  maxAnisotropy: number,
  mapId: MapId = activeMapId,
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const cfg = MAP_CONFIGS[mapId];
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  ctx.fillStyle = cfg.tileBase;
  ctx.fillRect(0, 0, size, size);

  const mottlePalette =
    mapId === 'frostpeak'
      ? [
          'rgba(220, 232, 240, 0.3)',
          'rgba(170, 188, 200, 0.25)',
          'rgba(130, 146, 158, 0.2)',
          'rgba(245, 250, 255, 0.28)',
        ]
      : mapId === 'redrock'
        ? [
            'rgba(166, 102, 62, 0.25)',
            'rgba(208, 150, 96, 0.24)',
            'rgba(128, 72, 46, 0.22)',
            'rgba(182, 128, 82, 0.18)',
          ]
        : mapId === 'golden_basin'
          ? [
              'rgba(136, 114, 54, 0.26)',
              'rgba(164, 118, 52, 0.22)',
              'rgba(92, 74, 42, 0.22)',
              'rgba(176, 142, 68, 0.18)',
            ]
          : [
              'rgba(72, 90, 48, 0.25)',
              'rgba(112, 120, 74, 0.22)',
              'rgba(84, 72, 54, 0.2)',
              'rgba(136, 142, 92, 0.16)',
            ];

  // Organic soil / snow / sand mottling
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 4;
    const pick = Math.floor(Math.random() * mottlePalette.length);
    ctx.fillStyle = mottlePalette[pick];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine blades / wind ripples / pine needles
  ctx.lineWidth = 1;
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 3 + Math.random() * 5;
    const ang = Math.random() * Math.PI * 2;
    ctx.strokeStyle =
      mapId === 'frostpeak'
        ? Math.random() > 0.45
          ? 'rgba(255, 255, 255, 0.28)'
          : 'rgba(132, 152, 168, 0.22)'
        : mapId === 'redrock'
          ? Math.random() > 0.45
            ? 'rgba(110, 58, 36, 0.26)'
            : 'rgba(224, 178, 126, 0.24)'
          : Math.random() > 0.45
            ? 'rgba(65, 84, 42, 0.3)'
            : 'rgba(128, 134, 86, 0.25)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(42, 42);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = mapId === 'frostpeak' ? '#c8c8c8' : '#dadada';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const v = 185 + Math.floor(Math.random() * 60);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(42, 42);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createTerrainMesh(
  maxAnisotropy: number,
  mapId: MapId = activeMapId,
): THREE.Mesh {
  const cfg = MAP_CONFIGS[mapId];
  const segs = 184;
  const size = WORLD_RADIUS * 2.15;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();

  const cGrass = new THREE.Color(cfg.groundGrass);
  const cMoss = new THREE.Color(cfg.groundMoss);
  const cSand = new THREE.Color(cfg.groundSand);
  const cRock = new THREE.Color(cfg.groundRock);
  const cSnow = new THREE.Color(cfg.groundSnow);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z, mapId);
    pos.setY(i, y);

    const slope = groundSlopeAt(x, z, mapId);

    if (y < WATER_LEVEL + 0.45) {
      color.copy(cSand);
    } else if (slope > 0.24 || y > 16) {
      const rockMix = THREE.MathUtils.clamp((slope - 0.16) * 3.5, 0, 1);
      color.copy(cMoss).lerp(cRock, Math.max(rockMix, y > 18 ? 0.85 : 0.35));
      if (mapId === 'frostpeak' && y > 14 && slope < 0.36) {
        color.lerp(cSnow, THREE.MathUtils.smoothstep(y, 14, 24));
      } else if (y > 26) {
        color.lerp(cSnow, THREE.MathUtils.smoothstep(y, 26, 35));
      }
    } else {
      const patch = valueNoise(x * 0.05, z * 0.05);
      color.copy(cGrass).lerp(cMoss, patch);
    }

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const { map, roughnessMap } = createGroundTextures(maxAnisotropy, mapId);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map,
    roughnessMap,
    roughness: mapId === 'frostpeak' ? 0.8 : 0.92,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

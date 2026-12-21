import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Map as MapIcon, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CAMP_SAFEZONE_CENTER,
  CAMP_SAFEZONE_RADIUS,
  PLAYABLE_RADIUS,
  WATER_LEVEL,
  creekCenterXAt,
  groundHeightAt,
} from '../game/terrain';
import { MapId, MinimapSnapshot } from '../game/types';
import { MAP_CONFIGS } from '../game/worldCatalog';

interface MinimapProps {
  mapId: MapId;
  minimap: MinimapSnapshot;
  isScoped: boolean;
}

const TERRAIN_EXTENT = 228; // world meters half-width baked into offscreen map
const BAKE_SIZE = 256;
const MAP_CSS_SIZE = 172;
const BRIDGE_Z_COORDS = [-58, 4, 62];

interface BridgeFootprint {
  westX: number;
  westZ: number;
  eastX: number;
  eastZ: number;
}

function computeBridgeFootprints(): BridgeFootprint[] {
  const list: BridgeFootprint[] = [];
  for (const bz of BRIDGE_Z_COORDS) {
    const cx = creekCenterXAt(bz);
    const dxDz = (creekCenterXAt(bz + 2.5) - creekCenterXAt(bz - 2.5)) / 5;
    const yaw = -Math.atan(dxDz);
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);

    let westSpan = 9.5;
    while (westSpan < 19) {
      const wx = cx - westSpan * cosYaw;
      const wz = bz + westSpan * sinYaw;
      if (groundHeightAt(wx, wz) > WATER_LEVEL + 0.38) break;
      westSpan += 0.8;
    }

    let eastSpan = 9.5;
    while (eastSpan < 19) {
      const ex = cx + eastSpan * cosYaw;
      const ez = bz - eastSpan * sinYaw;
      if (groundHeightAt(ex, ez) > WATER_LEVEL + 0.38) break;
      eastSpan += 0.8;
    }

    const halfSpan = Math.max(westSpan, eastSpan) + 2.2;
    list.push({
      westX: cx - halfSpan * cosYaw,
      westZ: bz + halfSpan * sinYaw,
      eastX: cx + halfSpan * cosYaw,
      eastZ: bz - halfSpan * sinYaw,
    });
  }
  return list;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function bakeTerrainCanvas(mapId: MapId): HTMLCanvasElement {
  const cfg = MAP_CONFIGS[mapId];
  const pal = cfg.minimap;
  const canvas = document.createElement('canvas');
  canvas.width = BAKE_SIZE;
  canvas.height = BAKE_SIZE;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(BAKE_SIZE, BAKE_SIZE);
  const data = img.data;

  const heights = new Float32Array(BAKE_SIZE * BAKE_SIZE);
  const step = (TERRAIN_EXTENT * 2) / (BAKE_SIZE - 1);

  for (let py = 0; py < BAKE_SIZE; py++) {
    const z = -TERRAIN_EXTENT + py * step;
    for (let px = 0; px < BAKE_SIZE; px++) {
      const x = -TERRAIN_EXTENT + px * step;
      heights[py * BAKE_SIZE + px] = groundHeightAt(x, z, mapId);
    }
  }

  const cDeepWater = pal.deepWater;
  const cShallowWater = pal.shallowWater;
  const cSand = pal.sand;
  const cMeadow = pal.meadow;
  const cForest = pal.forest;
  const cRock = pal.rock;
  const cSnow = pal.snow;

  for (let py = 0; py < BAKE_SIZE; py++) {
    const z = -TERRAIN_EXTENT + py * step;
    for (let px = 0; px < BAKE_SIZE; px++) {
      const x = -TERRAIN_EXTENT + px * step;
      const idx = py * BAKE_SIZE + px;
      const h = heights[idx];
      const dist = Math.hypot(x, z);

      // Finite-difference slope for subtle NW->SE topographic hillshading
      const hL = heights[py * BAKE_SIZE + Math.max(0, px - 1)];
      const hR = heights[py * BAKE_SIZE + Math.min(BAKE_SIZE - 1, px + 1)];
      const hU = heights[Math.max(0, py - 1) * BAKE_SIZE + px];
      const hD = heights[Math.min(BAKE_SIZE - 1, py + 1) * BAKE_SIZE + px];
      const dx = (hR - hL) / (2 * step);
      const dz = (hD - hU) / (2 * step);
      const shade = clamp(0.92 + (-dx * 0.55 - dz * 0.55) * 1.15, 0.58, 1.24);

      let rgb: [number, number, number];
      if (h < WATER_LEVEL) {
        const depth = clamp((WATER_LEVEL - h) / 2.2, 0, 1);
        rgb = mixRgb(cShallowWater, cDeepWater, depth);
      } else if (h < WATER_LEVEL + 0.55) {
        rgb = mixRgb(cSand, cMeadow, (h - WATER_LEVEL) / 0.55);
      } else if (h > 25) {
        rgb = mixRgb(cRock, cSnow, (h - 25) / 10);
      } else if (h > 11) {
        rgb = mixRgb(cForest, cRock, (h - 11) / 11);
      } else {
        const t = clamp((h - (WATER_LEVEL + 0.55)) / 10, 0, 1);
        rgb = mixRgb(cMeadow, cForest, t * 0.72);
      }

      let r = rgb[0] * (h < WATER_LEVEL ? 1 : shade);
      let g = rgb[1] * (h < WATER_LEVEL ? 1 : shade);
      let b = rgb[2] * (h < WATER_LEVEL ? 1 : shade);

      // Subtle topographic contour rings above water
      if (h > WATER_LEVEL + 0.6) {
        const band = Math.floor(h / 4);
        const bandR = Math.floor(hR / 4);
        const bandD = Math.floor(hD / 4);
        if (band !== bandR || band !== bandD) {
          r *= 0.84;
          g *= 0.84;
          b *= 0.84;
        }
      }

      // Gently darken terrain outside playable valley boundary
      if (dist > PLAYABLE_RADIUS) {
        const outT = clamp((dist - PLAYABLE_RADIUS) / 18, 0, 1);
        const factor = 1 - outT * 0.32;
        r *= factor;
        g *= factor;
        b *= factor;
      }

      const o = idx * 4;
      data[o] = clamp(Math.round(r), 0, 255);
      data[o + 1] = clamp(Math.round(g), 0, 255);
      data[o + 2] = clamp(Math.round(b), 0, 255);
      data[o + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // Helper to convert world XZ -> baked canvas coordinates
  const toBake = (wx: number, wz: number): [number, number] => [
    ((wx + TERRAIN_EXTENT) / (TERRAIN_EXTENT * 2)) * BAKE_SIZE,
    ((wz + TERRAIN_EXTENT) / (TERRAIN_EXTENT * 2)) * BAKE_SIZE,
  ];

  // Playable valley perimeter ring
  const [cx0, cz0] = toBake(0, 0);
  const boundaryR = (PLAYABLE_RADIUS / (TERRAIN_EXTENT * 2)) * BAKE_SIZE;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx0, cz0, boundaryR, 0, Math.PI * 2);
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(244, 241, 234, 0.32)';
  ctx.stroke();
  ctx.restore();

  // Render the 3 timber bridges spanning the creek
  const bridges = computeBridgeFootprints();
  for (const br of bridges) {
    const [wx, wy] = toBake(br.westX, br.westZ);
    const [ex, ey] = toBake(br.eastX, br.eastZ);
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(ex, ey);
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = 'rgba(26, 18, 12, 0.8)';
    ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#b08456';
    ctx.stroke();
    ctx.restore();
  }

  return canvas;
}

function formatCoord(val: number, pos: string, neg: string): string {
  const n = Math.round(val);
  if (n === 0) return '0';
  return `${Math.abs(n)}${n > 0 ? pos : neg}`;
}

export const Minimap: React.FC<MinimapProps> = ({ mapId, minimap, isScoped }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainRef = useRef<HTMLCanvasElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'KeyM') {
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    terrainRef.current = bakeTerrainCanvas(mapId);
  }, [mapId]);

  useEffect(() => {
    if (collapsed || isScoped) return;
    const canvas = canvasRef.current;
    const terrain = terrainRef.current;
    if (!canvas || !terrain) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const backing = Math.round(MAP_CSS_SIZE * dpr);
    if (canvas.width !== backing || canvas.height !== backing) {
      canvas.width = backing;
      canvas.height = backing;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    const viewRadius = zoomed ? 68 : 216;
    const centerX = zoomed ? minimap.playerX : 0;
    const centerZ = zoomed ? minimap.playerZ : 0;

    // Background fill for areas past baked terrain rim when zoomed at edges
    ctx.fillStyle = '#18201b';
    ctx.fillRect(0, 0, MAP_CSS_SIZE, MAP_CSS_SIZE);

    // Draw baked terrain aligned to current view window (safe even past rim)
    const dstScale = MAP_CSS_SIZE / (viewRadius * 2);
    const dstX = (-TERRAIN_EXTENT - centerX + viewRadius) * dstScale;
    const dstY = (-TERRAIN_EXTENT - centerZ + viewRadius) * dstScale;
    const dstSize = TERRAIN_EXTENT * 2 * dstScale;

    ctx.drawImage(terrain, dstX, dstY, dstSize, dstSize);

    // Subtle vignette inside minimap border for crisp readability
    const vig = ctx.createRadialGradient(
      MAP_CSS_SIZE / 2,
      MAP_CSS_SIZE / 2,
      MAP_CSS_SIZE * 0.34,
      MAP_CSS_SIZE / 2,
      MAP_CSS_SIZE / 2,
      MAP_CSS_SIZE * 0.72,
    );
    vig.addColorStop(0, 'rgba(10, 14, 11, 0)');
    vig.addColorStop(1, 'rgba(10, 14, 11, 0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, MAP_CSS_SIZE, MAP_CSS_SIZE);

    const toScreen = (wx: number, wz: number): [number, number] => [
      (wx - centerX + viewRadius) * dstScale,
      (wz - centerZ + viewRadius) * dstScale,
    ];

    // Camp safezone blue circular border
    const [szSX, szSY] = toScreen(CAMP_SAFEZONE_CENTER.x, CAMP_SAFEZONE_CENTER.z);
    const szR = CAMP_SAFEZONE_RADIUS * dstScale;
    ctx.save();
    ctx.beginPath();
    ctx.arc(szSX, szSY, szR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fill();
    ctx.lineWidth = zoomed ? 2.1 : 1.7;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();
    ctx.restore();

    // Outfitter shop marker
    const [shopSX, shopSY] = toScreen(minimap.shopX, minimap.shopZ);
    const clampedShopX = clamp(shopSX, 8, MAP_CSS_SIZE - 8);
    const clampedShopY = clamp(shopSY, 8, MAP_CSS_SIZE - 8);
    ctx.save();
    ctx.translate(clampedShopX, clampedShopY);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0d1410';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
    ctx.strokeRect(-3.8, -3.8, 7.6, 7.6);
    ctx.fillStyle = '#0d1410';
    ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
    ctx.restore();

    // Wildlife & remote hunter markers
    for (const m of minimap.markers) {
      const [mx, my] = toScreen(m.x, m.z);
      if (mx < -6 || mx > MAP_CSS_SIZE + 6 || my < -6 || my > MAP_CSS_SIZE + 6) {
        continue;
      }

      if (m.kind === 'animal') {
        ctx.beginPath();
        ctx.arc(mx, my, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(235, 232, 218, 0.85)';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(14, 18, 15, 0.78)';
        ctx.stroke();
      } else if (m.kind === 'attracted') {
        ctx.beginPath();
        ctx.arc(mx, my, 5.2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.6)';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(mx, my, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = '#34d399';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#0d1410';
        ctx.stroke();
      } else if (m.kind === 'downed') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#f59e0b';
        ctx.strokeStyle = '#0d1410';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
        ctx.strokeRect(-3.4, -3.4, 6.8, 6.8);
        ctx.restore();
      } else if (m.kind === 'predator') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.beginPath();
        ctx.moveTo(0, -5.2);
        ctx.lineTo(4.6, 3.8);
        ctx.lineTo(-4.6, 3.8);
        ctx.closePath();
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#0d1410';
        ctx.lineWidth = 1.4;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (m.kind === 'poacher') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#0d1410';
        ctx.lineWidth = 1.3;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Pinched cowboy hat crown
        ctx.beginPath();
        ctx.moveTo(-4.0, 1.0);
        ctx.quadraticCurveTo(-3.4, -5.2, -1.6, -4.6);
        ctx.quadraticCurveTo(0, -3.1, 1.6, -4.6);
        ctx.quadraticCurveTo(3.4, -5.2, 4.0, 1.0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark hatband stripe across base of crown
        ctx.beginPath();
        ctx.moveTo(-3.6, 0.2);
        ctx.lineTo(3.6, 0.2);
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Wide upturned cowboy hat brim
        ctx.beginPath();
        ctx.moveTo(-7.6, -0.3);
        ctx.quadraticCurveTo(-4.2, 3.6, 0, 2.5);
        ctx.quadraticCurveTo(4.2, 3.6, 7.6, -0.3);
        ctx.quadraticCurveTo(4.4, 1.2, 0, 1.0);
        ctx.quadraticCurveTo(-4.4, 1.2, -7.6, -0.3);
        ctx.closePath();
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#0d1410';
        ctx.lineWidth = 1.1;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (m.kind === 'loot') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.beginPath();
        ctx.arc(0, 0, 4.1, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#0d1410';
        ctx.lineWidth = 1.3;
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0d1410';
        ctx.font = '700 6px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 0.4);
        ctx.restore();
      } else if (m.kind === 'hunter') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = m.color || '#38bdf8';
        ctx.strokeStyle = '#0d1410';
        ctx.lineWidth = 1.3;
        ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
        ctx.strokeRect(-3.4, -3.4, 6.8, 6.8);
        ctx.restore();
      }
    }

    // Player FOV cone & directional chevron
    const [px, py] = toScreen(minimap.playerX, minimap.playerZ);
    const fwdX = -Math.sin(minimap.yaw);
    const fwdZ = -Math.cos(minimap.yaw);
    const angle = Math.atan2(fwdZ, fwdX);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);

    // Subtle sight cone
    const coneLen = zoomed ? 28 : 22;
    const coneHalf = 0.44;
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, coneLen);
    grad.addColorStop(0, 'rgba(245, 158, 11, 0.34)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, coneLen, -coneHalf, coneHalf);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Directional chevron pointing along +X (rotated by player heading)
    ctx.beginPath();
    ctx.moveTo(6.2, 0);
    ctx.lineTo(-4.2, -4.1);
    ctx.lineTo(-2.1, 0);
    ctx.lineTo(-4.2, 4.1);
    ctx.closePath();
    ctx.fillStyle = '#f4f1ea';
    ctx.strokeStyle = '#111512';
    ctx.lineWidth = 1.4;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cardinal direction labels pinned inside frame
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cardinals: [string, number, number][] = [
      ['N', MAP_CSS_SIZE / 2, 9],
      ['S', MAP_CSS_SIZE / 2, MAP_CSS_SIZE - 9],
      ['W', 9, MAP_CSS_SIZE / 2],
      ['E', MAP_CSS_SIZE - 9, MAP_CSS_SIZE / 2],
    ];
    for (const [label, tx, ty] of cardinals) {
      ctx.fillStyle = 'rgba(11, 15, 12, 0.68)';
      ctx.fillRect(tx - 6, ty - 5.5, 12, 11);
      ctx.fillStyle = label === 'N' ? '#f59e0b' : 'rgba(244, 241, 234, 0.78)';
      ctx.fillText(label, tx, ty + 0.5);
    }

    ctx.restore();
  }, [mapId, minimap, zoomed, collapsed, isScoped]);

  if (isScoped) return null;

  const shopDist = Math.round(
    Math.hypot(minimap.shopX - minimap.playerX, minimap.shopZ - minimap.playerZ),
  );

  if (collapsed) {
    return (
      <div className="fixed top-20 left-4 z-20 pointer-events-auto">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="bg-[#111512]/88 hover:bg-[#1a201c] border border-white/14 px-2.5 py-1.5 text-[11px] font-medium text-[#d5d8d1] hover:text-[#f4f1ea] flex items-center gap-1.5 cursor-pointer"
        >
          <MapIcon className="w-3.5 h-3.5 text-[#f59e0b]" />
          <span>Map [M]</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-75" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed top-20 left-4 z-20 pointer-events-auto hidden sm:flex flex-col bg-[#111512]/88 border border-white/14 shadow-lg">
      {/* Header Controls */}
      <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-white/10 text-[10px]">
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="flex items-center gap-1 text-[#d5d8d1] hover:text-[#f4f1ea] font-medium cursor-pointer"
          title="Hide minimap (M)"
        >
          <MapIcon className="w-3 h-3 text-[#f59e0b]" />
          <span>{MAP_CONFIGS[mapId].shortName} [M]</span>
          <ChevronUp className="w-3 h-3 opacity-70" />
        </button>
        <button
          type="button"
          onClick={() => setZoomed((z) => !z)}
          className="flex items-center gap-1 text-[#94a39b] hover:text-[#f4f1ea] font-mono tabular-nums cursor-pointer"
          title="Toggle minimap zoom"
        >
          {zoomed ? (
            <>
              <ZoomOut className="w-3 h-3" />
              <span>Close</span>
            </>
          ) : (
            <>
              <ZoomIn className="w-3 h-3" />
              <span>Valley</span>
            </>
          )}
        </button>
      </div>

      {/* Terrain & Entity Canvas */}
      <canvas
        ref={canvasRef}
        className="block"
        style={{ width: MAP_CSS_SIZE, height: MAP_CSS_SIZE }}
        aria-label="Valley terrain minimap"
      />

      {/* Minimal Coordinates & Camp Distance Footer */}
      <div className="flex items-center justify-between gap-2 px-2 py-1 border-t border-white/10 text-[10px] font-mono tabular-nums text-[#94a39b]">
        <span>
          {formatCoord(minimap.playerX, 'E', 'W')} {formatCoord(minimap.playerZ, 'S', 'N')}
        </span>
        <span className="text-[#7dd3fc]">Camp {shopDist}m</span>
      </div>
    </div>
  );
};

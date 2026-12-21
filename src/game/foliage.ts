import * as THREE from 'three';
import { MapId } from './types';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Merges indexed BufferGeometries that all share position, normal, uv, and color attributes.
 */
function mergeGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertCount = 0;
  let indexCount = 0;
  for (const g of geos) {
    vertCount += g.attributes.position.count;
    indexCount += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const indices = new Uint32Array(indexCount);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norm = g.attributes.normal as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute;
    const col = g.attributes.color as THREE.BufferAttribute | undefined;

    for (let i = 0; i < pos.count; i++) {
      const vi = (vOffset + i) * 3;
      const ui = (vOffset + i) * 2;
      positions[vi] = pos.getX(i);
      positions[vi + 1] = pos.getY(i);
      positions[vi + 2] = pos.getZ(i);
      normals[vi] = norm.getX(i);
      normals[vi + 1] = norm.getY(i);
      normals[vi + 2] = norm.getZ(i);
      uvs[ui] = uv.getX(i);
      uvs[ui + 1] = uv.getY(i);
      if (col) {
        colors[vi] = col.getX(i);
        colors[vi + 1] = col.getY(i);
        colors[vi + 2] = col.getZ(i);
      } else {
        colors[vi] = 1;
        colors[vi + 1] = 1;
        colors[vi + 2] = 1;
      }
    }

    if (g.index) {
      for (let i = 0; i < g.index.count; i++) {
        indices[iOffset + i] = g.index.getX(i) + vOffset;
      }
      iOffset += g.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += pos.count;
    }

    vOffset += pos.count;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.setIndex(new THREE.BufferAttribute(indices, 1));
  return out;
}

function paintVertexColors(
  geo: THREE.BufferGeometry,
  fn: (x: number, y: number, z: number, u: number, v: number) => [number, number, number],
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [r, g, b] = fn(pos.getX(i), pos.getY(i), pos.getZ(i), uv.getX(i), uv.getY(i));
    cols[i * 3] = r;
    cols[i * 3 + 1] = g;
    cols[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
}

export function createBarkTexture(
  kind: 'pine' | 'birch' | 'juniper',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(kind === 'birch' ? 4019 : kind === 'juniper' ? 7717 : 2131);

  if (kind === 'birch') {
    ctx.fillStyle = '#ddd7ca';
    ctx.fillRect(0, 0, w, h);

    // Subtle papery shading bands
    for (let i = 0; i < 42; i++) {
      const y = rand() * h;
      const bh = 3 + rand() * 14;
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(248, 245, 238, 0.45)' : 'rgba(182, 174, 158, 0.35)';
      ctx.fillRect(0, y, w, bh);
    }

    // Dark horizontal birch lenticels
    for (let i = 0; i < 160; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 8 + rand() * 34;
      const th = 1 + rand() * 2.5;
      ctx.fillStyle = `rgba(48, 42, 36, ${0.45 + rand() * 0.4})`;
      ctx.fillRect(x, y, len, th);
    }

    // Occasional diamond eye knots
    for (let i = 0; i < 12; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 5 + rand() * 9;
      const ry = 3 + rand() * 5;
      ctx.fillStyle = 'rgba(38, 32, 27, 0.85)';
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const base = kind === 'juniper' ? '#5e4b3c' : '#4a3525';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Deep vertical furrowed bark ridges
    for (let i = 0; i < 220; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const segW = 2 + rand() * 6;
      const segH = 18 + rand() * 60;
      const dark = rand() > 0.45;
      if (kind === 'juniper') {
        ctx.fillStyle = dark
          ? `rgba(42, 31, 22, ${0.35 + rand() * 0.45})`
          : `rgba(128, 102, 78, ${0.28 + rand() * 0.35})`;
      } else {
        ctx.fillStyle = dark
          ? `rgba(28, 18, 12, ${0.4 + rand() * 0.42})`
          : `rgba(116, 80, 52, ${0.28 + rand() * 0.34})`;
      }
      ctx.fillRect(x, y, segW, segH);
    }

    // Subtle lichen / moss specks
    for (let i = 0; i < 45; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 1.5 + rand() * 4;
      ctx.fillStyle =
        kind === 'juniper'
          ? 'rgba(138, 148, 118, 0.22)'
          : 'rgba(84, 108, 72, 0.2)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPineBoughTexture(
  style: 'conifer' | 'snow_spruce' | 'juniper' | 'autumn_pine',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(
    style === 'snow_spruce' ? 9112 : style === 'juniper' ? 6203 : 3344,
  );

  ctx.clearRect(0, 0, size, size);

  const baseX = size / 2;
  const baseY = size - 6;

  // Helper: paint a dense overlapping pine needle tuft so mipmaps never erode silhouettes
  const paintLushTuft = (
    cx: number,
    cy: number,
    dirAng: number,
    radiusX: number,
    radiusY: number,
    bright: number,
    needleCount: number,
  ) => {
    // 1. Soft dark interior needle-bed body for solid silhouette at distance
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(dirAng);
    const coreShade = Math.round(112 * bright);
    const cr = Math.min(255, Math.round(coreShade * (style === 'autumn_pine' ? 1.0 : 0.8)));
    const cg = Math.min(255, Math.round(coreShade * 1.05));
    const cb = Math.min(255, Math.round(coreShade * (style === 'snow_spruce' ? 1.04 : 0.82)));
    ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
    ctx.beginPath();
    ctx.ellipse(radiusX * 0.25, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Layered individual radiating pine needles for crisp close-up texture
    for (let i = 0; i < needleCount; i++) {
      const spread = (rand() - 0.5) * 1.75;
      const a = dirAng + spread;
      const nl = (radiusX * 0.85 + rand() * radiusX * 0.72) * (style === 'juniper' ? 0.82 : 1.0);
      const ox = cx + (rand() - 0.5) * radiusY * 0.8;
      const oy = cy + (rand() - 0.5) * radiusY * 0.8;
      const ex = ox + Math.cos(a) * nl;
      const ey = oy + Math.sin(a) * nl;

      const shade = Math.round((138 + rand() * 88) * bright);
      const r = Math.min(255, Math.round(shade * (style === 'autumn_pine' ? 1.05 : 0.84)));
      const g = Math.min(255, Math.round(shade * 1.06));
      const b = Math.min(255, Math.round(shade * (style === 'snow_spruce' ? 1.08 : 0.8)));

      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = style === 'juniper' ? 4.8 : 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // 3. Soft snow cushions clinging to upper needle sprays on Frostpeak spruces
    if (style === 'snow_spruce' && rand() > 0.34) {
      ctx.save();
      ctx.translate(cx, cy - radiusY * 0.18);
      ctx.rotate(dirAng);
      ctx.fillStyle = `rgba(236, 245, 255, ${0.78 + rand() * 0.2})`;
      ctx.beginPath();
      ctx.ellipse(
        radiusX * 0.28,
        0,
        radiusX * (0.45 + rand() * 0.35),
        radiusY * (0.42 + rand() * 0.28),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    }
  };

  // Dark woody spine hidden beneath overlapping boughlets
  ctx.strokeStyle = 'rgb(74, 52, 36)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(baseX, 20);
  ctx.stroke();

  // Alternating lush lateral boughlets forming a crisp triangular evergreen bough spray
  const rows = style === 'juniper' ? 10 : 14;
  for (let row = 0; row < rows; row++) {
    const t = row / (rows - 1); // 0 = base near trunk, 1 = outer tip
    const y = baseY - 10 - t * (size - 34);
    const envelope =
      style === 'juniper'
        ? Math.sin(Math.pow(1 - t * 0.72, 0.85) * Math.PI * 0.65)
        : Math.pow(1 - t * 0.88, 0.82) * 1.05;
    const lateralLen = (style === 'juniper' ? 88 : 112) * Math.max(0.22, envelope);
    const bright = 0.66 + t * 0.42;

    // Dense central spine tuft
    paintLushTuft(baseX, y, -Math.PI / 2, 26 * (1 - t * 0.42), 18 * (1 - t * 0.38), bright * 0.82, 10);

    for (const side of [-1, 1]) {
      const sy = y + (rand() - 0.5) * 8;
      const tipX = baseX + side * lateralLen * (0.86 + rand() * 0.24);
      const tipY = sy - lateralLen * (style === 'juniper' ? 0.22 : 0.42);
      const ang = Math.atan2(tipY - sy, tipX - baseX);

      ctx.strokeStyle = 'rgb(72, 50, 34)';
      ctx.lineWidth = 3.5 * (1 - t * 0.55);
      ctx.beginPath();
      ctx.moveTo(baseX, sy);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      const steps = 4;
      for (let s = 1; s <= steps; s++) {
        const st = s / steps;
        const px = THREE.MathUtils.lerp(baseX, tipX, st);
        const py = THREE.MathUtils.lerp(sy, tipY, st);
        const scale = (1 - t * 0.42) * (0.72 + (1 - st) * 0.36);
        paintLushTuft(
          px,
          py,
          ang,
          24 * scale,
          14 * scale,
          bright * (0.78 + st * 0.28),
          style === 'juniper' ? 10 : 14,
        );
      }
    }
  }

  // Crisp feathered leading tip tuft
  paintLushTuft(baseX, 24, -Math.PI / 2, 22, 12, 1.16, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates an alpha-cutout deciduous leaf cluster texture for aspens, birches & cottonwoods.
 */
export function createLeafClusterTexture(
  mapId: MapId,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(mapId === 'golden_basin' ? 8821 : 5507);

  ctx.clearRect(0, 0, size, size);

  // Subtle branching twig frame
  ctx.strokeStyle = 'rgb(96, 78, 62)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.94);
  ctx.lineTo(size * 0.5, size * 0.26);
  ctx.stroke();

  for (const [tx, ty] of [
    [0.24, 0.48],
    [0.76, 0.44],
    [0.28, 0.68],
    [0.72, 0.66],
    [0.36, 0.28],
    [0.64, 0.26],
  ]) {
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * Math.min(0.84, ty + 0.16));
    ctx.lineTo(size * tx, size * ty);
    ctx.stroke();
  }

  // Painted overlapping aspen/birch leaves (neutral bright grayscale-tinted so instanceColor tints cleanly)
  const leafCount = 96;
  for (let i = 0; i < leafCount; i++) {
    const r = Math.pow(rand(), 0.62) * (size * 0.41);
    const a = rand() * Math.PI * 2;
    const lx = size * 0.5 + Math.cos(a) * r;
    const ly = size * 0.49 + Math.sin(a) * r * 0.94;
    const rx = 10 + rand() * 11;
    const ry = 13 + rand() * 13;
    const rot = rand() * Math.PI * 2;

    const bright = 0.68 + (1 - r / (size * 0.44)) * 0.14 + (1 - ly / size) * 0.22 + rand() * 0.16;
    const rv = Math.min(255, Math.round(205 * bright));
    const gv = Math.min(255, Math.round(212 * bright));
    const bv = Math.min(255, Math.round(188 * bright));

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${rv},${gv},${bv})`;
    ctx.beginPath();
    ctx.moveTo(0, -ry);
    ctx.quadraticCurveTo(rx * 1.15, -ry * 0.15, 0, ry * 0.85);
    ctx.quadraticCurveTo(-rx * 1.15, -ry * 0.15, 0, -ry);
    ctx.fill();

    // Subtle midrib vein
    ctx.strokeStyle = `rgba(92, 92, 74, 0.28)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -ry * 0.75);
    ctx.lineTo(0, ry * 0.75);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Builds a realistic tall tapered pine trunk with a broad flared root buttress
 * and short gnarled dead lower stub branches.
 */
export function createConiferTrunkGeo(isJuniper: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const height = isJuniper ? 3.2 : 12.2;
  const rBottom = isJuniper ? 0.29 : 0.36;
  const rTop = isJuniper ? 0.08 : 0.055;
  const geo = new THREE.CylinderGeometry(rTop, rBottom, height, 8, 6);
  geo.translate(0, height / 2, 0);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = y / height;
    // Broad root flare near the ground
    const flare = y < 1.3 ? 1 + Math.pow(1 - y / 1.3, 2) * 0.65 : 1;
    // Subtle natural organic trunk lean/bow
    const bendX = isJuniper ? Math.sin(t * Math.PI * 1.2) * 0.32 : Math.sin(t * Math.PI) * 0.09;
    const bendZ = isJuniper ? Math.cos(t * Math.PI) * 0.14 : 0;
    pos.setXYZ(i, x * flare + bendX, y, z * flare + bendZ);
  }
  geo.computeVertexNormals();
  parts.push(geo);

  // Add short dead weathered branch stubs on lower bare pine trunk
  if (!isJuniper) {
    const stubDefs = [
      { y: 1.9, len: 0.78, yaw: 0.4, tilt: 1.28 },
      { y: 2.35, len: 0.92, yaw: 2.55, tilt: 1.18 },
      { y: 2.75, len: 0.85, yaw: 4.35, tilt: 1.24 },
      { y: 3.1, len: 0.68, yaw: 5.5, tilt: 1.32 },
    ];
    for (const s of stubDefs) {
      const stub = new THREE.CylinderGeometry(0.022, 0.052, s.len, 5, 1);
      stub.translate(0, s.len * 0.5, 0);
      stub.rotateZ(s.tilt);
      stub.rotateY(s.yaw);
      stub.translate(0, s.y, 0);
      stub.computeVertexNormals();
      parts.push(stub);
    }
  }

  return mergeGeos(parts);
}

/**
 * Builds a single drooping, curved bough frond pointing outward along +Z.
 * Positive pitchDown tilts the branch steeply downward like real evergreen skirts.
 */
function createCurvedBoughCard(
  width: number,
  length: number,
  droop: number,
  tipLift: number,
  innerAO: number,
  outerAO: number,
): THREE.BufferGeometry {
  const segW = 2;
  const segL = 4;
  const geo = new THREE.PlaneGeometry(width, length, segW, segL);
  // Shift so base sits at trunk (0,0,0) and tip extends outward along +Z
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, length / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const along = THREE.MathUtils.clamp(z / length, 0, 1);
    const across = Math.abs(x) / (width * 0.5);
    // Natural heavy downward arch + gentle upturned feathery tip + cupped cross-section
    const yOffset =
      -droop * Math.sin(along * Math.PI * 0.78) +
      Math.pow(along, 2.3) * tipLift -
      across * 0.22;
    pos.setY(i, yOffset);
    uv.setY(i, along);
  }
  geo.computeVertexNormals();
  paintVertexColors(geo, (_x, _y, _z, _u, v) => {
    const shade = THREE.MathUtils.lerp(innerAO, outerAO, Math.pow(v, 0.7));
    return [shade, shade, shade];
  });
  return geo;
}

export interface BoughWhorlRing {
  y: number;
  count: number;
  length: number;
  width: number;
  pitch: number; // positive tilts upward, negative droops downward
  droop: number;
  yawOffset: number;
  aoInner?: number;
  aoOuter?: number;
  addSideFin?: boolean; // adds vertical-angled needle curtain so pines never vanish edge-on
}

/**
 * Merges multiple radial whorls of curved 3D drooping bough fronds + vertical side volume fins
 * into a lush, unmistakable mountain pine silhouette.
 */
export function createBoughTierGeo(
  rings: BoughWhorlRing[],
  addCrownSpire = false,
  spireBaseY = 10.6,
  spireHeight = 2.6,
  addCoreShadow = false,
  coreBaseY = 3.2,
  coreHeight = 5.4,
  coreWidth = 1.9,
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = seededRand(Math.round(rings[0].y * 1000 + rings.length * 131));

  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const yaw = ring.yawOffset + (i / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.24;
      const len = ring.length * (0.86 + rand() * 0.28);
      const wid = ring.width * (0.9 + rand() * 0.24);
      const downPitch = -(ring.pitch + (rand() - 0.5) * 0.1);
      const dy = (rand() - 0.5) * 0.32;

      // Primary downward-draping arched bough frond
      const mainCard = createCurvedBoughCard(
        wid,
        len,
        ring.droop * (0.86 + rand() * 0.28),
        0.26 + rand() * 0.16,
        ring.aoInner ?? 0.44,
        ring.aoOuter ?? 1.06,
      );
      mainCard.rotateX(downPitch);
      mainCard.rotateZ((rand() - 0.5) * 0.14);
      mainCard.rotateY(yaw);
      mainCard.translate(0, ring.y + dy, 0);
      parts.push(mainCard);

      // Angled cross-fin card gives lush side-view volume & prevents flat pancake look
      if (ring.addSideFin) {
        const finCard = createCurvedBoughCard(
          wid * 0.72,
          len * 0.94,
          ring.droop * 0.75,
          0.18,
          (ring.aoInner ?? 0.44) * 0.88,
          (ring.aoOuter ?? 1.06) * 0.94,
        );
        finCard.rotateZ(i % 2 === 0 ? 0.98 : -0.98);
        finCard.rotateX(downPitch + 0.08);
        finCard.rotateY(yaw + (rand() - 0.5) * 0.08);
        finCard.translate(0, ring.y + dy - 0.08, 0);
        parts.push(finCard);
      }
    }
  }

  // Dark inner-crown needle volume prevents seeing bright sky holes straight through the pine center
  if (addCoreShadow) {
    for (let k = 0; k < 3; k++) {
      const core = new THREE.PlaneGeometry(coreWidth, coreHeight, 1, 3);
      const cp = core.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < cp.count; i++) {
        const yNorm = (cp.getY(i) + coreHeight * 0.5) / coreHeight;
        // Taper upward into a conical inner shadow silhouette
        cp.setX(i, cp.getX(i) * (1 - yNorm * 0.78));
      }
      core.computeVertexNormals();
      core.translate(0, coreBaseY + coreHeight * 0.5, 0);
      core.rotateY((k * Math.PI) / 3);
      paintVertexColors(core, (_x, _y, _z, _u, v) => {
        const s = 0.34 + v * 0.38;
        return [s, s, s];
      });
      parts.push(core);
    }
  }

  // Sharp tapered pine leader spire at the very apex
  if (addCrownSpire) {
    for (let k = 0; k < 3; k++) {
      const spire = new THREE.PlaneGeometry(1.45, spireHeight, 1, 2);
      spire.translate(0, spireBaseY + spireHeight * 0.5, 0);
      spire.rotateY((k * Math.PI) / 3 + 0.25);
      paintVertexColors(spire, (_x, _y, _z, _u, v) => {
        const s = 0.72 + v * 0.42;
        return [s, s, s];
      });
      parts.push(spire);
    }
  }

  return mergeGeos(parts);
}

/**
 * Builds a realistic birch/aspen trunk with root flare and 3 forked upper limbs.
 */
export function createBirchTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const mainH = 5.4;
  const main = new THREE.CylinderGeometry(0.085, 0.21, mainH, 7, 5);
  main.translate(0, mainH / 2, 0);
  const mp = main.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < mp.count; i++) {
    const x = mp.getX(i);
    const y = mp.getY(i);
    const z = mp.getZ(i);
    const flare = y < 0.75 ? 1 + Math.pow(1 - y / 0.75, 2) * 0.45 : 1;
    const t = y / mainH;
    mp.setXYZ(i, x * flare + Math.sin(t * Math.PI) * 0.14, y, z * flare + Math.cos(t * Math.PI) * 0.06);
  }
  main.computeVertexNormals();
  parts.push(main);

  // Forked limbs reaching into the crown
  const limbDefs = [
    { y: 3.1, len: 2.3, rB: 0.085, rT: 0.032, tilt: 0.56, yaw: 0.4 },
    { y: 3.55, len: 2.1, rB: 0.075, rT: 0.028, tilt: 0.62, yaw: 2.65 },
    { y: 3.9, len: 1.9, rB: 0.068, rT: 0.026, tilt: 0.5, yaw: 4.55 },
  ];
  for (const d of limbDefs) {
    const limb = new THREE.CylinderGeometry(d.rT, d.rB, d.len, 5, 2);
    limb.translate(0, d.len * 0.5, 0);
    limb.rotateZ(d.tilt);
    limb.rotateY(d.yaw);
    limb.translate(0, d.y, 0);
    limb.computeVertexNormals();
    parts.push(limb);
  }

  return mergeGeos(parts);
}

/**
 * Builds an airy multi-lobed deciduous crown out of intersecting curved leaf-cluster cards.
 */
export function createLeafCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = seededRand(1204);

  const lobes: Array<[number, number, number, number]> = [
    [0, 5.5, 0, 2.7],
    [0, 6.75, 0, 2.25],
    [0.95, 5.35, 0.55, 2.15],
    [-0.95, 5.25, 0.6, 2.1],
    [0.55, 5.4, -0.95, 2.15],
    [-0.75, 5.6, -0.75, 2.05],
    [0.35, 6.35, 0.72, 1.85],
    [-0.45, 6.2, -0.62, 1.85],
  ];

  for (const [lx, ly, lz, s] of lobes) {
    // Two crossed curved cards per lobe for full 360-degree silhouette
    for (let k = 0; k < 2; k++) {
      const card = new THREE.PlaneGeometry(s, s, 2, 2);
      const pos = card.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        // Gentle cup curvature so cards never read paper-flat
        const cup = -((px * px + py * py) / (s * s)) * 0.42;
        pos.setZ(i, cup);
      }
      card.computeVertexNormals();
      card.rotateX((rand() - 0.5) * 0.65);
      card.rotateY(k * (Math.PI * 0.5) + (rand() - 0.5) * 0.5);
      card.translate(lx, ly, lz);

      const heightBoost = THREE.MathUtils.clamp((ly - 4.4) / 2.8, 0, 1);
      paintVertexColors(card, (_x, _y, _z, _u, v) => {
        const shade = 0.62 + heightBoost * 0.28 + v * 0.22;
        return [shade, shade, shade];
      });
      parts.push(card);
    }
  }

  return mergeGeos(parts);
}

/**
 * Builds a lush multi-blade curved grass clump geometry with vertex AO root-to-tip shading.
 */
export function createGrassClumpGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = seededRand(777);
  const bladeCount = 8;

  for (let i = 0; i < bladeCount; i++) {
    const yaw = (i / bladeCount) * Math.PI * 2 + (rand() - 0.5) * 0.48;
    const h = 0.48 + rand() * 0.46;
    const baseW = 0.068 + rand() * 0.032;
    const bend = 0.16 + rand() * 0.26;
    const rOff = 0.04 + rand() * 0.14;

    const segsY = 3;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    for (let s = 0; s <= segsY; s++) {
      const t = s / segsY;
      const w = baseW * (1 - t * 0.92);
      const y = t * h;
      const zCurve = Math.pow(t, 1.85) * bend;
      // Subtle ambient occlusion: dark earthy base rising to sunlit tip
      const ao = THREE.MathUtils.lerp(0.38, 1.18, Math.pow(t, 0.72));

      positions.push(-w * 0.5, y, zCurve, w * 0.5, y, zCurve);
      // Upward-tilted normals for soft natural meadow lighting
      normals.push(0, 0.72, 0.69, 0, 0.72, 0.69);
      uvs.push(0, t, 1, t);
      colors.push(ao, ao, ao, ao, ao, ao);

      if (s < segsY) {
        const a = s * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }

    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    blade.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    blade.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    blade.setIndex(indices);
    blade.rotateY(yaw);
    blade.translate(Math.cos(yaw) * rOff, 0, Math.sin(yaw) * rOff);
    parts.push(blade);
  }

  return mergeGeos(parts);
}

/**
 * Adds subtle world-space wind sway to any PBR MeshStandardMaterial via onBeforeCompile.
 */
export function applyWindSway(
  mat: THREE.MeshStandardMaterial,
  windUniforms: { uTime: { value: number } },
  strength: number,
  speed: number,
  heightStart: number,
): void {
  mat.customProgramCacheKey = () =>
    `wind_${strength.toFixed(4)}_${speed.toFixed(2)}_${heightStart.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayMask = clamp((position.y - ${heightStart.toFixed(2)}) * 0.45, 0.0, 1.0);
        #ifdef USE_INSTANCING
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instOrigin = vec3(0.0);
        #endif
        float phase = instOrigin.x * 0.17 + instOrigin.z * 0.13;
        float sway = sin(uWindTime * ${speed.toFixed(2)} + phase + position.y * 0.65) * ${strength.toFixed(4)} * swayMask;
        transformed.x += sway;
        transformed.z += sway * 0.55;`,
      );
  };
}

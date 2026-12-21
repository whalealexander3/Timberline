import * as THREE from 'three';

export type BulletSurfaceKind = 'stone' | 'wood' | 'earth' | 'hide';

export interface BulletHoleManager {
  spawnWorldHole: (
    point: THREE.Vector3,
    worldNormal: THREE.Vector3,
    surface: BulletSurfaceKind,
    scaleMultiplier?: number,
  ) => void;
  attachLocalHole: (
    parent: THREE.Object3D,
    localPoint: THREE.Vector3,
    localNormal: THREE.Vector3,
    surface: BulletSurfaceKind,
    scaleMultiplier?: number,
  ) => void;
  setWorldVisible: (visible: boolean) => void;
  clearWorldHoles: () => void;
  dispose: () => void;
}

const MAX_WORLD_HOLES = 90;
const _zAxis = new THREE.Vector3(0, 0, 1);
const _quat = new THREE.Quaternion();

function createBulletHoleTexture(kind: BulletSurfaceKind): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Deterministic pseudo-random per surface kind for crisp organic edges
  let seed =
    kind === 'stone' ? 101 : kind === 'wood' ? 202 : kind === 'earth' ? 303 : 404;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Outer halo (soot / disturbed dirt / bruised rim)
  const haloGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 58);
  if (kind === 'stone') {
    haloGrad.addColorStop(0, 'rgba(30, 30, 28, 0.85)');
    haloGrad.addColorStop(0.36, 'rgba(138, 134, 126, 0.78)');
    haloGrad.addColorStop(0.65, 'rgba(72, 70, 66, 0.35)');
    haloGrad.addColorStop(1, 'rgba(40, 40, 38, 0)');
  } else if (kind === 'wood') {
    haloGrad.addColorStop(0, 'rgba(22, 14, 8, 0.92)');
    haloGrad.addColorStop(0.38, 'rgba(176, 126, 72, 0.82)');
    haloGrad.addColorStop(0.66, 'rgba(92, 58, 30, 0.42)');
    haloGrad.addColorStop(1, 'rgba(46, 28, 14, 0)');
  } else if (kind === 'earth') {
    haloGrad.addColorStop(0, 'rgba(18, 13, 8, 0.92)');
    haloGrad.addColorStop(0.4, 'rgba(84, 62, 38, 0.8)');
    haloGrad.addColorStop(0.72, 'rgba(54, 40, 26, 0.35)');
    haloGrad.addColorStop(1, 'rgba(35, 25, 16, 0)');
  } else {
    haloGrad.addColorStop(0, 'rgba(18, 4, 4, 0.96)');
    haloGrad.addColorStop(0.38, 'rgba(128, 22, 22, 0.88)');
    haloGrad.addColorStop(0.7, 'rgba(85, 14, 14, 0.42)');
    haloGrad.addColorStop(1, 'rgba(50, 8, 8, 0)');
  }
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.fill();

  // Radial micro-cracks / wood splinters / soil scuffs
  const crackCount = kind === 'wood' ? 10 : 12;
  for (let i = 0; i < crackCount; i++) {
    const baseAngle = (i / crackCount) * Math.PI * 2 + (rand() - 0.5) * 0.32;
    const len = 24 + rand() * 24;
    ctx.strokeStyle =
      kind === 'stone'
        ? 'rgba(32, 31, 29, 0.65)'
        : kind === 'wood'
          ? 'rgba(204, 152, 92, 0.65)'
          : kind === 'earth'
            ? 'rgba(38, 28, 18, 0.6)'
            : 'rgba(95, 16, 16, 0.55)';
    ctx.lineWidth = kind === 'wood' ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(baseAngle) * 10, cy + Math.sin(baseAngle) * 10);
    const midR = len * 0.55;
    const wobble = (rand() - 0.5) * 0.25;
    ctx.lineTo(
      cx + Math.cos(baseAngle + wobble) * midR,
      cy + Math.sin(baseAngle + wobble) * midR,
    );
    ctx.lineTo(cx + Math.cos(baseAngle) * len, cy + Math.sin(baseAngle) * len);
    ctx.stroke();
  }

  // Jagged inner entry cavity
  ctx.fillStyle = kind === 'hide' ? '#120303' : '#0d0c0b';
  ctx.beginPath();
  const points = 16;
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2;
    const r = 13 + (rand() - 0.5) * 6;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Subtle rim highlight on upper-left edge for depth illusion
  ctx.strokeStyle =
    kind === 'stone'
      ? 'rgba(205, 200, 190, 0.45)'
      : kind === 'wood'
        ? 'rgba(222, 176, 114, 0.5)'
        : kind === 'earth'
          ? 'rgba(128, 98, 66, 0.35)'
          : 'rgba(175, 42, 42, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 17, Math.PI * 0.85, Math.PI * 1.75);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBulletHoleManager(scene: THREE.Scene): BulletHoleManager {
  const worldGroup = new THREE.Group();
  worldGroup.name = 'bulletHolesWorld';
  scene.add(worldGroup);

  const sharedGeo = new THREE.PlaneGeometry(1, 1);

  const kinds: BulletSurfaceKind[] = ['stone', 'wood', 'earth', 'hide'];
  const textures: Record<BulletSurfaceKind, THREE.CanvasTexture> = {} as Record<
    BulletSurfaceKind,
    THREE.CanvasTexture
  >;
  const materials: Record<BulletSurfaceKind, THREE.MeshBasicMaterial> =
    {} as Record<BulletSurfaceKind, THREE.MeshBasicMaterial>;

  for (const kind of kinds) {
    const tex = createBulletHoleTexture(kind);
    textures[kind] = tex;
    materials[kind] = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide,
    });
  }

  const worldHoles: THREE.Mesh[] = [];

  const orientMesh = (
    mesh: THREE.Mesh,
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    offset: number,
    scale: number,
  ) => {
    mesh.position.copy(pos).addScaledVector(normal, offset);
    _quat.setFromUnitVectors(_zAxis, normal);
    mesh.quaternion.copy(_quat);
    mesh.rotateZ(Math.random() * Math.PI * 2);
    mesh.scale.setScalar(scale);
  };

  const spawnWorldHole = (
    point: THREE.Vector3,
    worldNormal: THREE.Vector3,
    surface: BulletSurfaceKind,
    scaleMultiplier = 1,
  ) => {
    if (worldHoles.length >= MAX_WORLD_HOLES) {
      const oldest = worldHoles.shift();
      if (oldest) {
        worldGroup.remove(oldest);
      }
    }
    const mesh = new THREE.Mesh(sharedGeo, materials[surface]);
    const baseSize = surface === 'earth' ? 0.16 : 0.13;
    const scale = baseSize * scaleMultiplier * (0.85 + Math.random() * 0.35);
    orientMesh(mesh, point, worldNormal, 0.014, scale);
    mesh.renderOrder = 2;
    worldGroup.add(mesh);
    worldHoles.push(mesh);
  };

  const attachLocalHole = (
    parent: THREE.Object3D,
    localPoint: THREE.Vector3,
    localNormal: THREE.Vector3,
    surface: BulletSurfaceKind,
    scaleMultiplier = 1,
  ) => {
    const mesh = new THREE.Mesh(sharedGeo, materials[surface]);
    const scale = 0.095 * scaleMultiplier * (0.9 + Math.random() * 0.25);
    orientMesh(mesh, localPoint, localNormal, 0.012, scale);
    mesh.renderOrder = 3;
    parent.add(mesh);
  };

  const setWorldVisible = (visible: boolean) => {
    worldGroup.visible = visible;
  };

  const clearWorldHoles = () => {
    for (const h of worldHoles) {
      worldGroup.remove(h);
    }
    worldHoles.length = 0;
  };

  const dispose = () => {
    clearWorldHoles();
    scene.remove(worldGroup);
    sharedGeo.dispose();
    for (const kind of kinds) {
      materials[kind].dispose();
      textures[kind].dispose();
    }
  };

  return {
    spawnWorldHole,
    attachLocalHole,
    setWorldVisible,
    clearWorldHoles,
    dispose,
  };
}

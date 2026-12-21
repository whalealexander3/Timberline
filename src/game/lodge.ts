import * as THREE from 'three';
import { ObstacleCollider } from './environment';
import { createHuntingRifle, createMountedBust } from './models';
import { MountedSlot } from './types';

export interface LodgeHandle {
  group: THREE.Group;
  plaqueTargets: THREE.Mesh[];
  colliders: ObstacleCollider[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  syncMounts: (mounts: MountedSlot[]) => void;
  setAimedPlaque: (index: number | null) => void;
  update: (elapsed: number) => void;
}

function createWoodPlankTexture(baseHex: string, darkHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const toneShift = (row % 3) * 8 - 8;
    ctx.fillStyle = `rgba(0,0,0,${toneShift > 0 ? 0.04 : 0})`;
    ctx.fillRect(0, y, 512, plankH);

    // Subtle wood grain lines
    for (let g = 0; g < 16; g++) {
      const gy = y + 4 + g * 3.8;
      ctx.strokeStyle = darkHex;
      ctx.globalAlpha = 0.14 + Math.random() * 0.12;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + (Math.random() - 0.5) * 4, 340, gy + (Math.random() - 0.5) * 4, 512, gy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Plank seam
    ctx.fillStyle = 'rgba(18, 12, 8, 0.55)';
    ctx.fillRect(0, y, 512, 2);
    const jointX = ((row * 173) % 400) + 40;
    ctx.fillRect(jointX, y, 2, plankH);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShieldPlaqueGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.34);
  shape.bezierCurveTo(0.24, -0.26, 0.28, -0.04, 0.24, 0.24);
  shape.lineTo(0.16, 0.32);
  shape.lineTo(0, 0.29);
  shape.lineTo(-0.16, 0.32);
  shape.lineTo(-0.24, 0.24);
  shape.bezierCurveTo(-0.28, -0.04, -0.24, -0.26, 0, -0.34);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  return geo;
}

export function buildLodge(isSoftwareGl: boolean): LodgeHandle {
  const group = new THREE.Group();
  group.visible = false;

  const width = 14;
  const depth = 12;
  const wallH = 4.2;

  const floorTex = createWoodPlankTexture('#5c3c24', '#2d1a0d');
  const wallTex = createWoodPlankTexture('#6e4b2e', '#3c2514');

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.84,
    metalness: 0.02,
  });
  const darkBeamMat = new THREE.MeshStandardMaterial({
    color: 0x3b2617,
    roughness: 0.86,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c5b57,
    roughness: 0.92,
    flatShading: true,
  });
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x3d2314,
    roughness: 0.45,
    metalness: 0.06,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xcfa44d,
    roughness: 0.26,
    metalness: 0.92,
  });

  // Floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Woven Hearth Rug
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.025, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x7c3626, roughness: 0.95 }),
  );
  rug.position.set(0, 0.013, -1.8);
  rug.receiveShadow = true;
  group.add(rug);

  const rugBorder = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.028, 2.6),
    new THREE.MeshStandardMaterial({ color: 0xb08b57, roughness: 0.94 }),
  );
  rugBorder.position.set(0, 0.015, -1.8);
  group.add(rugBorder);

  // Walls (North -Z, South +Z, West -X, East +X)
  const northWall = new THREE.Mesh(
    new THREE.BoxGeometry(width, wallH, 0.35),
    timberMat,
  );
  northWall.position.set(0, wallH / 2, -depth / 2);
  northWall.receiveShadow = true;
  group.add(northWall);

  const southWall = new THREE.Mesh(
    new THREE.BoxGeometry(width, wallH, 0.35),
    timberMat,
  );
  southWall.position.set(0, wallH / 2, depth / 2);
  southWall.receiveShadow = true;
  group.add(southWall);

  const westWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, wallH, depth),
    timberMat,
  );
  westWall.position.set(-width / 2, wallH / 2, 0);
  westWall.receiveShadow = true;
  group.add(westWall);

  const eastWall = new THREE.Mesh(
    new THREE.BoxGeometry(0.35, wallH, depth),
    timberMat,
  );
  eastWall.position.set(width / 2, wallH / 2, 0);
  eastWall.receiveShadow = true;
  group.add(eastWall);

  // Pitched Ceiling & Exposed Rafters
  const roofLeft = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.2, depth + 0.4),
    darkBeamMat,
  );
  roofLeft.position.set(-width * 0.25, wallH + 0.85, 0);
  roofLeft.rotation.z = 0.28;
  group.add(roofLeft);

  const roofRight = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.2, depth + 0.4),
    darkBeamMat,
  );
  roofRight.position.set(width * 0.25, wallH + 0.85, 0);
  roofRight.rotation.z = -0.28;
  group.add(roofRight);

  for (let bz = -4.2; bz <= 4.2; bz += 2.8) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.3, 0.22, 0.24),
      darkBeamMat,
    );
    beam.position.set(0, wallH - 0.1, bz);
    group.add(beam);
  }

  // Stone Fireplace on North Wall (-Z)
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, wallH + 1.4, 0.85),
    stoneMat,
  );
  chimney.position.set(0, (wallH + 1.4) / 2, -depth / 2 + 0.42);
  chimney.castShadow = !isSoftwareGl;
  chimney.receiveShadow = true;
  group.add(chimney);

  const firebox = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.15, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x161311, roughness: 0.95 }),
  );
  firebox.position.set(0, 0.62, -depth / 2 + 0.64);
  group.add(firebox);

  const mantle = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 0.18, 0.42),
    walnutMat,
  );
  mantle.position.set(0, 1.42, -depth / 2 + 0.84);
  group.add(mantle);

  // Fire Logs & Glowing Embers
  const emberMat = new THREE.MeshStandardMaterial({
    color: 0xff6a1a,
    emissive: 0xff5500,
    emissiveIntensity: 2.2,
    roughness: 0.6,
  });
  const embers = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 0.32), emberMat);
  embers.position.set(0, 0.18, -depth / 2 + 0.68);
  group.add(embers);

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffa834,
    transparent: true,
    opacity: 0.86,
  });
  const flameCone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 7), flameMat);
  flameCone.position.set(0, 0.52, -depth / 2 + 0.68);
  group.add(flameCone);

  const fireLight = new THREE.PointLight(0xff8e3c, 5.5, 18, 1.5);
  fireLight.position.set(0, 1.05, -depth / 2 + 1.15);
  group.add(fireLight);

  // Warm overhead cabin chandelier lights
  const lanternLightA = new THREE.PointLight(0xffcb8a, 4.2, 16, 1.3);
  lanternLightA.position.set(0, 3.6, 0.6);
  group.add(lanternLightA);

  const lanternLightB = new THREE.PointLight(0xffcb8a, 3.2, 14, 1.4);
  lanternLightB.position.set(0, 3.2, 3.8);
  group.add(lanternLightB);

  const cabinAmbient = new THREE.HemisphereLight(0xffe1be, 0x3b2616, 0.85);
  group.add(cabinAmbient);

  // Cabin Window on South Wall (twilight alpine glow)
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.7, 0.12),
    darkBeamMat,
  );
  windowFrame.position.set(-3.4, 2.15, depth / 2 - 0.18);
  group.add(windowFrame);

  const windowGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.45),
    new THREE.MeshBasicMaterial({ color: 0x3b5875 }),
  );
  windowGlass.rotation.y = Math.PI;
  windowGlass.position.set(-3.4, 2.15, depth / 2 - 0.25);
  group.add(windowGlass);

  // Spare Hunting Rifle Rack on South Wall
  const rackBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.72, 0.06),
    walnutMat,
  );
  rackBack.position.set(3.4, 1.95, depth / 2 - 0.22);
  group.add(rackBack);
  const rackRifle = createHuntingRifle(isSoftwareGl);
  rackRifle.group.rotation.y = Math.PI / 2;
  rackRifle.group.position.set(3.4, 1.96, depth / 2 - 0.3);
  group.add(rackRifle.group);

  // Rustic Cabin Table & Bench (East-Center)
  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.1, 1.15),
    walnutMat,
  );
  tableTop.position.set(3.2, 0.82, 2.2);
  tableTop.castShadow = !isSoftwareGl;
  group.add(tableTop);
  [
    [-0.9, -0.45],
    [0.9, -0.45],
    [-0.9, 0.45],
    [0.9, 0.45],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), darkBeamMat);
    leg.position.set(3.2 + lx, 0.4, 2.2 + lz);
    group.add(leg);
  });

  // Fireside Armchair (West-North)
  const chairSeat = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.42, 0.88),
    new THREE.MeshStandardMaterial({ color: 0x5c3624, roughness: 0.78 }),
  );
  chairSeat.position.set(-2.5, 0.28, -2.5);
  chairSeat.rotation.y = 0.52;
  group.add(chairSeat);
  const chairBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.72, 0.22),
    new THREE.MeshStandardMaterial({ color: 0x5c3624, roughness: 0.78 }),
  );
  chairBack.position.set(-2.72, 0.72, -2.76);
  chairBack.rotation.y = 0.52;
  group.add(chairBack);

  const colliders: ObstacleCollider[] = [
    { x: 3.2, z: 2.2, radius: 1.25 },
    { x: -2.6, z: -2.6, radius: 0.85 },
    { x: 0, z: -depth / 2 + 0.65, radius: 1.55 },
  ];

  // --- 8 Carved Walnut Wall Plaques ---
  interface PlaqueSlot {
    root: THREE.Group;
    mountAnchor: THREE.Group;
    highlightRing: THREE.Mesh;
    targetMesh: THREE.Mesh;
    currentBust: THREE.Group | null;
    mountedKey: string | null;
  }

  const plaquePlacements: { pos: [number, number, number]; rotY: number }[] = [
    // Flanking Fireplace (North Wall)
    { pos: [-3.4, 2.15, -depth / 2 + 0.2], rotY: 0 },
    { pos: [3.4, 2.15, -depth / 2 + 0.2], rotY: 0 },
    // West Wall (3 slots)
    { pos: [-width / 2 + 0.2, 2.15, -3.0], rotY: Math.PI / 2 },
    { pos: [-width / 2 + 0.2, 2.15, 0.0], rotY: Math.PI / 2 },
    { pos: [-width / 2 + 0.2, 2.15, 3.0], rotY: Math.PI / 2 },
    // East Wall (3 slots)
    { pos: [width / 2 - 0.2, 2.15, -3.0], rotY: -Math.PI / 2 },
    { pos: [width / 2 - 0.2, 2.15, 0.0], rotY: -Math.PI / 2 },
    { pos: [width / 2 - 0.2, 2.15, 3.0], rotY: -Math.PI / 2 },
  ];

  const shieldGeo = createShieldPlaqueGeometry();
  const plaqueTargets: THREE.Mesh[] = [];
  const slots: PlaqueSlot[] = [];

  plaquePlacements.forEach((cfg, idx) => {
    const slotRoot = new THREE.Group();
    slotRoot.position.set(...cfg.pos);
    slotRoot.rotation.y = cfg.rotY;

    const shield = new THREE.Mesh(shieldGeo, walnutMat);
    shield.castShadow = !isSoftwareGl;
    slotRoot.add(shield);

    const nameplate = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.065, 0.02),
      brassMat,
    );
    nameplate.position.set(0, -0.21, 0.055);
    slotRoot.add(nameplate);

    const highlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.41, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    highlightRing.position.set(0, 0.02, 0.065);
    highlightRing.visible = false;
    slotRoot.add(highlightRing);

    // Generous invisible raycast target for easy aiming at plaques
    const hitProxy = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.92, 0.42),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitProxy.position.set(0, 0.05, 0.18);
    hitProxy.userData.plaqueIndex = idx;
    hitProxy.layers.enable(2);
    slotRoot.add(hitProxy);
    plaqueTargets.push(hitProxy);

    const mountAnchor = new THREE.Group();
    mountAnchor.position.set(0, 0.04, 0.055);
    slotRoot.add(mountAnchor);

    group.add(slotRoot);
    slots.push({
      root: slotRoot,
      mountAnchor,
      highlightRing,
      targetMesh: hitProxy,
      currentBust: null,
      mountedKey: null,
    });
  });

  const syncMounts = (mounts: MountedSlot[]) => {
    slots.forEach((slot, idx) => {
      const m = mounts.find((item) => item.slotIndex === idx);
      const nextKey = m ? `${m.trophyId}_${m.species}_${m.trophyFactor}` : null;
      if (slot.mountedKey === nextKey) return;

      if (slot.currentBust) {
        slot.mountAnchor.remove(slot.currentBust);
        slot.currentBust = null;
      }
      slot.mountedKey = nextKey;

      if (m) {
        const bust = createMountedBust(m.species, m.trophyFactor);
        slot.mountAnchor.add(bust);
        slot.currentBust = bust;
      }
    });
  };

  const setAimedPlaque = (index: number | null) => {
    slots.forEach((s, i) => {
      s.highlightRing.visible = index === i;
    });
  };

  const update = (elapsed: number) => {
    // Cozy flickering hearth firelight & flame scale
    const flicker =
      Math.sin(elapsed * 9.5) * 0.45 + Math.cos(elapsed * 14.3) * 0.35;
    fireLight.intensity = 5.4 + flicker;
    flameCone.scale.set(
      1 + Math.sin(elapsed * 7) * 0.08,
      1 + Math.cos(elapsed * 11) * 0.16,
      1 + Math.sin(elapsed * 8) * 0.08,
    );
    emberMat.emissiveIntensity = 2.0 + Math.sin(elapsed * 5.2) * 0.35;
  };

  return {
    group,
    plaqueTargets,
    colliders,
    bounds: {
      minX: -width / 2 + 0.72,
      maxX: width / 2 - 0.72,
      minZ: -depth / 2 + 0.75,
      maxZ: depth / 2 - 0.72,
    },
    syncMounts,
    setAimedPlaque,
    update,
  };
}

import * as THREE from 'three';
import { HitZone, SpeciesId } from './types';

export interface RifleRig {
  group: THREE.Group;
  boltGroup: THREE.Group;
  muzzleFlash: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
}

export interface CrossbowRig {
  group: THREE.Group;
  loadedBolt: THREE.Group;
  muzzlePoint: THREE.Object3D;
}

export interface BlowgunRig {
  group: THREE.Group;
  muzzlePoint: THREE.Object3D;
}

export interface FishingRodRig {
  group: THREE.Group;
  rodPivot: THREE.Group;
  tipPoint: THREE.Object3D;
  reelHandle: THREE.Group;
}

export interface HunterRig {
  root: THREE.Group;
  hipsPivot: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  armsPivot: THREE.Group;
  packGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  rifle: RifleRig;
  crossbow: CrossbowRig;
  blowgun: BlowgunRig;
  fishingRod: FishingRodRig;
}

export interface AnimalRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  neckPivot: THREE.Group;
  headPivot: THREE.Group;
  tail: THREE.Mesh;
  legs: [THREE.Group, THREE.Group, THREE.Group, THREE.Group]; // FL, FR, BL, BR
  hitTargets: THREE.Mesh[];
  beaconRing: THREE.Mesh;
  baseHipHeight: number;
}

function createWalnutTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4e2e1b';
  ctx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 2) {
    ctx.strokeStyle =
      y % 6 === 0 ? 'rgba(32, 16, 8, 0.36)' : 'rgba(98, 58, 32, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, y + Math.sin(y * 0.2) * 2);
    ctx.bezierCurveTo(85, y - 3, 170, y + 3, 256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHuntingRifle(isSoftwareGl: boolean): RifleRig {
  const group = new THREE.Group();

  const walnutMat = new THREE.MeshStandardMaterial({
    map: createWalnutTexture(),
    roughness: 0.62,
    metalness: 0.05,
  });

  const bluedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e242a,
    roughness: 0.24,
    metalness: 0.9,
  });

  const matteSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2c3238,
    roughness: 0.42,
    metalness: 0.78,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89e4b,
    roughness: 0.26,
    metalness: 0.92,
  });

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a6a8a,
    roughness: 0.05,
    metalness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.75,
    transparent: true,
    opacity: isSoftwareGl ? 0.55 : 1,
    ior: 1.55,
    clearcoat: 1.0,
  });

  // 1. Carved buttstock (ExtrudeGeometry)
  const stockShape = new THREE.Shape();
  stockShape.moveTo(0, 0);
  stockShape.lineTo(0.28, 0.02);
  stockShape.lineTo(0.32, -0.05);
  stockShape.lineTo(0.25, -0.07);
  stockShape.lineTo(0.02, -0.11);
  stockShape.lineTo(0, -0.02);
  const stockGeo = new THREE.ExtrudeGeometry(stockShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  stockGeo.translate(0, 0, -0.021);
  const stock = new THREE.Mesh(stockGeo, walnutMat);
  stock.rotation.y = Math.PI / 2;
  stock.position.set(0, -0.045, 0.22);
  group.add(stock);

  // 2. Fore-end wood cradle
  const foreGeo = new THREE.BoxGeometry(0.046, 0.045, 0.36);
  const foreEnd = new THREE.Mesh(foreGeo, walnutMat);
  foreEnd.position.set(0, -0.032, -0.14);
  group.add(foreEnd);

  // 3. Recoil pad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(0.046, 0.105, 0.022),
    new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.88 }),
  );
  pad.position.set(0, -0.095, 0.235);
  group.add(pad);

  // 4. Steel Receiver
  const receiver = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.22, 12),
    bluedSteelMat,
  );
  receiver.rotation.x = Math.PI / 2;
  receiver.position.set(0, 0, -0.02);
  group.add(receiver);

  // 5. Free-floating tapered barrel
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.015, 0.62, 12),
    bluedSteelMat,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.004, -0.43);
  group.add(barrel);

  // 6. Muzzle brake
  const brake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.013, 0.055, 10),
    matteSteelMat,
  );
  brake.rotation.x = Math.PI / 2;
  brake.position.set(0, 0.004, -0.755);
  group.add(brake);

  // 7. Bolt handle (animated on shot)
  const boltGroup = new THREE.Group();
  boltGroup.position.set(0.015, 0.006, 0.02);
  const boltStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.045, 8),
    brassMat,
  );
  boltStem.rotation.z = -Math.PI / 3;
  boltStem.position.set(0.018, -0.006, 0);
  boltGroup.add(boltStem);
  const boltKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.01, 10, 10),
    brassMat,
  );
  boltKnob.position.set(0.036, -0.015, 0);
  boltGroup.add(boltKnob);
  group.add(boltGroup);

  // 8. Scope mount rings
  [-0.08, 0.04].forEach((zOff) => {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.022, 12),
      matteSteelMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.046, zOff);
    group.add(ring);
    const stem = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.025, 0.02),
      matteSteelMat,
    );
    stem.position.set(0, 0.026, zOff);
    group.add(stem);
  });

  // 9. Optical Scope Tube + Bell + Turrets
  const scopeTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 0.28, 14),
    matteSteelMat,
  );
  scopeTube.rotation.x = Math.PI / 2;
  scopeTube.position.set(0, 0.052, -0.02);
  group.add(scopeTube);

  const scopeBell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.026, 0.018, 0.09, 14),
    bluedSteelMat,
  );
  scopeBell.rotation.x = Math.PI / 2;
  scopeBell.position.set(0, 0.052, -0.18);
  group.add(scopeBell);

  const scopeEye = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.018, 0.06, 14),
    bluedSteelMat,
  );
  scopeEye.rotation.x = Math.PI / 2;
  scopeEye.position.set(0, 0.052, 0.13);
  group.add(scopeEye);

  const turretTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.016, 10),
    brassMat,
  );
  turretTop.position.set(0, 0.072, -0.02);
  group.add(turretTop);

  const ocularLens = new THREE.Mesh(
    new THREE.CircleGeometry(0.019, 14),
    lensMat,
  );
  ocularLens.position.set(0, 0.052, 0.161);
  group.add(ocularLens);

  // 10. Trigger guard
  const guard = new THREE.Mesh(
    new THREE.TorusGeometry(0.02, 0.0035, 6, 12, Math.PI),
    matteSteelMat,
  );
  guard.rotation.y = Math.PI / 2;
  guard.rotation.z = Math.PI;
  guard.position.set(0, -0.03, 0.03);
  group.add(guard);

  // Muzzle flash star
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.065, 0.22, 6),
    flashMat,
  );
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.004, -0.89);
  group.add(muzzleFlash);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.004, -0.79);
  group.add(muzzlePoint);

  return { group, boltGroup, muzzleFlash, muzzlePoint };
}

export function createCrossbowBoltMesh(): THREE.Group {
  const bolt = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({
    color: 0x26292d,
    roughness: 0.35,
    metalness: 0.55,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb9c0c7,
    roughness: 0.25,
    metalness: 0.88,
  });
  const fletchMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.55,
  });

  // Shaft pointing along -Z
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0048, 0.0048, 0.42, 7),
    shaftMat,
  );
  shaft.rotation.x = Math.PI / 2;
  bolt.add(shaft);

  // Broadhead tip at -Z end
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.013, 0.052, 4),
    steelMat,
  );
  tip.rotation.x = -Math.PI / 2;
  tip.position.z = -0.235;
  bolt.add(tip);

  // Three fletching vanes at +Z rear
  for (let i = 0; i < 3; i++) {
    const vane = new THREE.Mesh(
      new THREE.BoxGeometry(0.0025, 0.02, 0.068),
      fletchMat,
    );
    const a = (i / 3) * Math.PI * 2;
    vane.position.set(Math.sin(a) * 0.009, Math.cos(a) * 0.009, 0.165);
    vane.rotation.z = -a;
    bolt.add(vane);
  }

  return bolt;
}

export function createBlowgunDartMesh(): THREE.Group {
  const dart = new THREE.Group();
  const needleMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.85,
  });
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x2b1d14,
    roughness: 0.45,
  });
  const featherMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.72,
  });

  // Needle shaft along -Z
  const needle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0025, 0.0032, 0.22, 6),
    needleMat,
  );
  needle.rotation.x = Math.PI / 2;
  dart.add(needle);

  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.0055, 0.032, 6),
    tipMat,
  );
  tip.rotation.x = -Math.PI / 2;
  tip.position.z = -0.125;
  dart.add(tip);

  // Conical air-seal tail cone
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.014, 0.038, 8, 1, true),
    featherMat,
  );
  cone.rotation.x = Math.PI / 2;
  cone.position.z = 0.11;
  dart.add(cone);

  return dart;
}

export function createCrossbow(): CrossbowRig {
  const group = new THREE.Group();

  const walnutMat = new THREE.MeshStandardMaterial({
    map: createWalnutTexture(),
    roughness: 0.62,
    metalness: 0.05,
  });
  const compositeMat = new THREE.MeshStandardMaterial({
    color: 0x202522,
    roughness: 0.48,
    metalness: 0.35,
  });
  const limbMat = new THREE.MeshStandardMaterial({
    color: 0x2c332d,
    roughness: 0.36,
    metalness: 0.55,
  });
  const stringMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc2,
    roughness: 0.7,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89e4b,
    roughness: 0.28,
    metalness: 0.88,
  });

  // Main stock + flight rail
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 0.068, 0.44),
    walnutMat,
  );
  stock.position.set(0, -0.025, 0.02);
  group.add(stock);

  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.032, 0.48),
    compositeMat,
  );
  rail.position.set(0, 0.018, -0.22);
  group.add(rail);

  // Foregrip & butt plate
  const foregrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.045, 0.16),
    compositeMat,
  );
  foregrip.position.set(0, -0.026, -0.22);
  group.add(foregrip);

  // Riser block at front of rail
  const riser = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.045, 0.06),
    compositeMat,
  );
  riser.position.set(0, 0.015, -0.45);
  group.add(riser);

  // Curved split prod limbs (left and right)
  [-1, 1].forEach((side) => {
    const limb = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.036, 0.024),
      limbMat,
    );
    limb.position.set(side * 0.18, 0.015, -0.39);
    limb.rotation.y = side * 0.42;
    group.add(limb);

    const cam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.018, 12),
      brassMat,
    );
    cam.position.set(side * 0.32, 0.015, -0.32);
    group.add(cam);

    // String segment from cam back to center latch
    const sDx = -side * 0.32;
    const sDz = 0.26;
    const sLen = Math.hypot(sDx, sDz);
    const stringHalf = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0025, 0.0025, sLen, 6),
      stringMat,
    );
    stringHalf.position.set(side * 0.16, 0.034, -0.19);
    stringHalf.rotation.z = Math.PI / 2;
    stringHalf.rotation.y = Math.atan2(sDz, Math.abs(sDx)) * -side;
    group.add(stringHalf);
  });

  // Front foot stirrup
  const stirrup = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.007, 6, 12, Math.PI * 1.25),
    compositeMat,
  );
  stirrup.rotation.x = Math.PI / 2;
  stirrup.rotation.z = -Math.PI * 0.625;
  stirrup.position.set(0, 0.01, -0.49);
  group.add(stirrup);

  // Compact optical sight rail & scope
  const sightTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.16, 12),
    compositeMat,
  );
  sightTube.rotation.x = Math.PI / 2;
  sightTube.position.set(0, 0.068, -0.06);
  group.add(sightTube);

  const sightMount = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.03, 0.09),
    brassMat,
  );
  sightMount.position.set(0, 0.044, -0.06);
  group.add(sightMount);

  // Loaded bolt resting on rail
  const loadedBolt = createCrossbowBoltMesh();
  loadedBolt.position.set(0, 0.036, -0.26);
  group.add(loadedBolt);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.036, -0.52);
  group.add(muzzlePoint);

  return { group, loadedBolt, muzzlePoint };
}

export function createBlowgun(): BlowgunRig {
  const group = new THREE.Group();

  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0x8b6c3e,
    roughness: 0.64,
    metalness: 0.04,
  });
  const nodeMat = new THREE.MeshStandardMaterial({
    color: 0x513b1f,
    roughness: 0.78,
  });
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0x2d241c,
    roughness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89e4b,
    roughness: 0.26,
    metalness: 0.9,
  });

  // Long natural bamboo blowpipe extending forward along -Z
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.015, 0.86, 12),
    bambooMat,
  );
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(0, 0, -0.26);
  group.add(pipe);

  // Bamboo node rings
  [-0.55, -0.28, -0.02].forEach((zOff) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.0145, 0.0025, 6, 12),
      nodeMat,
    );
    ring.position.set(0, 0, zOff);
    group.add(ring);
  });

  // Woven leather grip sleeve
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0165, 0.0165, 0.16, 12),
    wrapMat,
  );
  grip.rotation.x = Math.PI / 2;
  grip.position.set(0, 0, -0.14);
  group.add(grip);

  // Brass mouthpiece cup
  const mouthpiece = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.014, 0.045, 12),
    brassMat,
  );
  mouthpiece.rotation.x = Math.PI / 2;
  mouthpiece.position.set(0, 0, 0.18);
  group.add(mouthpiece);

  // Front sight brass bead
  const bead = new THREE.Mesh(
    new THREE.SphereGeometry(0.005, 8, 8),
    brassMat,
  );
  bead.position.set(0, 0.017, -0.66);
  group.add(bead);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0, -0.71);
  group.add(muzzlePoint);

  return { group, muzzlePoint };
}

export function createFishingRod(): FishingRodRig {
  const group = new THREE.Group();
  const rodPivot = new THREE.Group();
  group.add(rodPivot);

  const corkMat = new THREE.MeshStandardMaterial({
    color: 0xb98a5a,
    roughness: 0.85,
  });
  const blankMat = new THREE.MeshStandardMaterial({
    color: 0x22382f,
    roughness: 0.34,
    metalness: 0.45,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a44a,
    roughness: 0.25,
    metalness: 0.9,
  });
  const guideMat = new THREE.MeshStandardMaterial({
    color: 0xb8c0c8,
    roughness: 0.28,
    metalness: 0.88,
  });

  // Cork handle + reel seat along -Z
  const cork = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.017, 0.26, 10),
    corkMat,
  );
  cork.rotation.x = Math.PI / 2;
  cork.position.set(0, 0, 0.04);
  rodPivot.add(cork);

  const seat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.08, 10),
    brassMat,
  );
  seat.rotation.x = Math.PI / 2;
  seat.position.set(0, 0, -0.05);
  rodPivot.add(seat);

  // Spinning reel hung beneath seat
  const reelBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.042, 10),
    guideMat,
  );
  reelBody.rotation.x = Math.PI / 2;
  reelBody.position.set(0, -0.036, -0.07);
  rodPivot.add(reelBody);

  const reelHandle = new THREE.Group();
  reelHandle.position.set(0.028, -0.036, -0.07);
  const crankArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.036, 0.008),
    brassMat,
  );
  crankArm.position.y = 0.014;
  reelHandle.add(crankArm);
  const crankKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 0.018, 6),
    corkMat,
  );
  crankKnob.rotation.z = Math.PI / 2;
  crankKnob.position.set(0.009, 0.028, 0);
  reelHandle.add(crankKnob);
  rodPivot.add(reelHandle);

  // Tapered graphite rod sections with gentle upward/forward flex
  const lowerBlank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.011, 0.68, 8),
    blankMat,
  );
  lowerBlank.rotation.x = Math.PI / 2 + 0.06;
  lowerBlank.position.set(0, 0.022, -0.42);
  rodPivot.add(lowerBlank);

  const upperBlank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0028, 0.0065, 0.68, 8),
    blankMat,
  );
  upperBlank.rotation.x = Math.PI / 2 + 0.12;
  upperBlank.position.set(0, 0.082, -1.08);
  rodPivot.add(upperBlank);

  // Line guides
  [-0.28, -0.58, -0.88, -1.16, -1.39].forEach((zOff, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.011 - i * 0.0014, 0.0016, 5, 10),
      guideMat,
    );
    ring.position.set(0, 0.004 + i * 0.026, zOff);
    rodPivot.add(ring);
  });

  const tipPoint = new THREE.Object3D();
  tipPoint.position.set(0, 0.122, -1.42);
  rodPivot.add(tipPoint);

  return { group, rodPivot, tipPoint, reelHandle };
}

function tagHitMesh(
  mesh: THREE.Mesh,
  animalId: string,
  hitZone: HitZone,
  targets: THREE.Mesh[],
): void {
  mesh.userData.animalId = animalId;
  mesh.userData.hitZone = hitZone;
  mesh.layers.enable(1);
  targets.push(mesh);
}

function buildAntlers(
  parent: THREE.Group,
  mat: THREE.Material,
  scale: number,
  tines: number,
): void {
  [-1, 1].forEach((side) => {
    const beam = new THREE.Group();
    beam.position.set(side * 0.08 * scale, 0.13 * scale, -0.02 * scale);
    beam.rotation.z = -side * 0.42;
    beam.rotation.x = -0.25;

    const mainBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015 * scale, 0.026 * scale, 0.56 * scale, 7),
      mat,
    );
    mainBeam.position.y = 0.26 * scale;
    mainBeam.castShadow = true;
    beam.add(mainBeam);

    const upperBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01 * scale, 0.016 * scale, 0.36 * scale, 6),
      mat,
    );
    upperBeam.position.set(-side * 0.08 * scale, 0.52 * scale, 0.12 * scale);
    upperBeam.rotation.x = 0.52;
    upperBeam.rotation.z = side * 0.22;
    upperBeam.castShadow = true;
    beam.add(upperBeam);

    for (let t = 0; t < tines; t++) {
      const prong = new THREE.Mesh(
        new THREE.ConeGeometry(0.016 * scale, (0.22 - t * 0.02) * scale, 6),
        mat,
      );
      prong.position.set(
        -side * 0.03 * scale,
        (0.18 + t * 0.13) * scale,
        (0.08 + t * 0.03) * scale,
      );
      prong.rotation.x = 0.35 + t * 0.08;
      prong.castShadow = true;
      beam.add(prong);
    }

    parent.add(beam);
  });
}

function buildMoosePaddles(
  parent: THREE.Group,
  mat: THREE.Material,
  scale: number,
): void {
  [-1, 1].forEach((side) => {
    const paddleGroup = new THREE.Group();
    paddleGroup.position.set(side * 0.1 * scale, 0.12 * scale, -0.02 * scale);
    paddleGroup.rotation.z = -side * 0.92;
    paddleGroup.rotation.x = -0.18;

    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028 * scale, 0.036 * scale, 0.34 * scale, 7),
      mat,
    );
    stalk.position.y = 0.16 * scale;
    stalk.castShadow = true;
    paddleGroup.add(stalk);

    const palm = new THREE.Mesh(
      new THREE.BoxGeometry(0.32 * scale, 0.56 * scale, 0.055 * scale),
      mat,
    );
    palm.position.set(0, 0.42 * scale, 0.04 * scale);
    palm.rotation.y = side * 0.32;
    palm.castShadow = true;
    paddleGroup.add(palm);

    for (let i = 0; i < 4; i++) {
      const point = new THREE.Mesh(
        new THREE.ConeGeometry(0.028 * scale, 0.19 * scale, 6),
        mat,
      );
      point.position.set(
        side * (0.04 - i * 0.02) * scale,
        (0.28 + i * 0.13) * scale,
        0.16 * scale,
      );
      point.rotation.x = 1.05;
      point.rotation.z = -side * 0.25;
      point.castShadow = true;
      paddleGroup.add(point);
    }

    parent.add(paddleGroup);
  });
}

function buildCurledHorns(
  parent: THREE.Group,
  mat: THREE.Material,
  scale: number,
): void {
  [-1, 1].forEach((side) => {
    const hornGroup = new THREE.Group();
    hornGroup.position.set(side * 0.08 * scale, 0.11 * scale, -0.02 * scale);
    hornGroup.rotation.y = side * 0.38;
    hornGroup.rotation.z = -side * 0.25;

    const curl = new THREE.Mesh(
      new THREE.TorusGeometry(0.155 * scale, 0.048 * scale, 7, 16, Math.PI * 1.48),
      mat,
    );
    curl.position.set(side * 0.04 * scale, 0.02 * scale, -0.06 * scale);
    curl.rotation.y = Math.PI / 2;
    curl.rotation.z = -0.35;
    curl.castShadow = true;
    hornGroup.add(curl);

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.036 * scale, 0.12 * scale, 6),
      mat,
    );
    tip.position.set(side * 0.12 * scale, -0.04 * scale, 0.1 * scale);
    tip.rotation.x = 1.1;
    tip.rotation.z = -side * 0.45;
    tip.castShadow = true;
    hornGroup.add(tip);

    parent.add(hornGroup);
  });
}

interface SpeciesAppearance {
  scale: number;
  hipHeight: number;
  torsoLen: number;
  torsoRad: number;
  coatColor: number;
  maneColor: number;
  bellyColor: number;
  antlerColor: number;
  hoofColor: number;
  hasNeck: boolean;
  headOffsetY: number;
  headOffsetZ: number;
}

function getSpeciesAppearance(species: SpeciesId, trophyFactor: number): SpeciesAppearance {
  switch (species) {
    case 'elk':
      return {
        scale: 1.32 * trophyFactor,
        hipHeight: 0.88,
        torsoLen: 1.38,
        torsoRad: 0.32,
        coatColor: 0x8f6f4c,
        maneColor: 0x3d2a1c,
        bellyColor: 0xcab99c,
        antlerColor: 0xcfc2a3,
        hoofColor: 0x1d1a18,
        hasNeck: true,
        headOffsetY: 0.44,
        headOffsetZ: 0.28,
      };
    case 'boar':
      return {
        scale: 0.78 * trophyFactor,
        hipHeight: 0.52,
        torsoLen: 1.05,
        torsoRad: 0.34,
        coatColor: 0x3b312b,
        maneColor: 0x26201c,
        bellyColor: 0x4f433a,
        antlerColor: 0xe3dac6,
        hoofColor: 0x1d1a18,
        hasNeck: false,
        headOffsetY: 0.04,
        headOffsetZ: 0.16,
      };
    case 'moose':
      return {
        scale: 1.48 * trophyFactor,
        hipHeight: 0.94,
        torsoLen: 1.48,
        torsoRad: 0.36,
        coatColor: 0x3b2c22,
        maneColor: 0x241a14,
        bellyColor: 0x6b5c4d,
        antlerColor: 0xcbbba0,
        hoofColor: 0x161412,
        hasNeck: true,
        headOffsetY: 0.4,
        headOffsetZ: 0.32,
      };
    case 'bear':
      return {
        scale: 1.24 * trophyFactor,
        hipHeight: 0.62,
        torsoLen: 1.32,
        torsoRad: 0.42,
        coatColor: 0x4d3422,
        maneColor: 0x352216,
        bellyColor: 0x60432d,
        antlerColor: 0xd9cfb7,
        hoofColor: 0x171310,
        hasNeck: false,
        headOffsetY: 0.14,
        headOffsetZ: 0.22,
      };
    case 'wolf':
      return {
        scale: 0.86 * trophyFactor,
        hipHeight: 0.7,
        torsoLen: 1.28,
        torsoRad: 0.24,
        coatColor: 0x7c8287,
        maneColor: 0x43484c,
        bellyColor: 0xc9cdd0,
        antlerColor: 0xd9cfb7,
        hoofColor: 0x202224,
        hasNeck: true,
        headOffsetY: 0.28,
        headOffsetZ: 0.22,
      };
    case 'bighorn':
      return {
        scale: 0.94 * trophyFactor,
        hipHeight: 0.78,
        torsoLen: 1.22,
        torsoRad: 0.29,
        coatColor: 0x7d7268,
        maneColor: 0x5c5249,
        bellyColor: 0xe6e2d8,
        antlerColor: 0xc5b28f,
        hoofColor: 0x1e1b18,
        hasNeck: true,
        headOffsetY: 0.36,
        headOffsetZ: 0.24,
      };
    case 'fox':
      return {
        scale: 0.62 * trophyFactor,
        hipHeight: 0.56,
        torsoLen: 1.18,
        torsoRad: 0.2,
        coatColor: 0xc85d28,
        maneColor: 0x2a201c,
        bellyColor: 0xede6da,
        antlerColor: 0xd9cfb7,
        hoofColor: 0x1a1513,
        hasNeck: true,
        headOffsetY: 0.22,
        headOffsetZ: 0.2,
      };
    case 'whitetail':
    default:
      return {
        scale: 0.96 * trophyFactor,
        hipHeight: 0.88,
        torsoLen: 1.38,
        torsoRad: 0.32,
        coatColor: 0x9b6e44,
        maneColor: 0x765031,
        bellyColor: 0xe4dac5,
        antlerColor: 0xd9cfb7,
        hoofColor: 0x1d1a18,
        hasNeck: true,
        headOffsetY: 0.44,
        headOffsetZ: 0.28,
      };
  }
}

export function createAnimalModel(
  animalId: string,
  species: SpeciesId,
  trophyFactor: number,
): AnimalRig {
  const root = new THREE.Group();
  const hitTargets: THREE.Mesh[] = [];
  const ap = getSpeciesAppearance(species, trophyFactor);
  const scale = ap.scale;

  const isElk = species === 'elk';
  const isBoar = species === 'boar';
  const isMoose = species === 'moose';
  const isBear = species === 'bear';
  const isWolf = species === 'wolf';
  const isBighorn = species === 'bighorn';
  const isFox = species === 'fox';

  const coatMat = new THREE.MeshStandardMaterial({
    color: ap.coatColor,
    roughness: 0.86,
    metalness: 0.02,
  });
  const maneMat = new THREE.MeshStandardMaterial({
    color: ap.maneColor,
    roughness: 0.9,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: ap.bellyColor,
    roughness: 0.85,
  });
  const hoofMat = new THREE.MeshStandardMaterial({
    color: ap.hoofColor,
    roughness: 0.55,
  });
  const antlerMat = new THREE.MeshStandardMaterial({
    color: ap.antlerColor,
    roughness: 0.52,
    metalness: 0.06,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.15,
    metalness: 0.2,
  });

  const hipHeight = ap.hipHeight * scale;
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = hipHeight;
  root.add(bodyPivot);

  const torsoLen = ap.torsoLen * scale;
  const torsoRad = ap.torsoRad * scale;
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(torsoRad, torsoLen * 0.52, 6, 12),
    coatMat,
  );
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(isBear ? 1.02 : 0.88, 1, isBear ? 1.12 : 1.08);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);
  tagHitMesh(torso, animalId, 'body', hitTargets);

  // Chest / shoulder mass (+ distinctive shoulder hump for Bear & Moose)
  const chest = new THREE.Mesh(
    new THREE.SphereGeometry(torsoRad * (isBear ? 1.14 : isMoose ? 1.1 : 1.04), 10, 10),
    isBoar || isElk || isMoose || isBear || isWolf ? maneMat : coatMat,
  );
  chest.position.set(
    0,
    (isBear ? 0.14 : isMoose ? 0.12 : 0.02) * scale,
    torsoLen * 0.28,
  );
  chest.scale.set(isBear ? 0.96 : 0.86, isBear || isMoose ? 1.16 : 1.05, 1.0);
  chest.castShadow = true;
  bodyPivot.add(chest);
  tagHitMesh(chest, animalId, 'body', hitTargets);

  // Vital heart/lung hitbox inside chest
  const vitalProxy = new THREE.Mesh(
    new THREE.SphereGeometry(torsoRad * 0.68, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  vitalProxy.position.set(0, -0.02 * scale, torsoLen * 0.24);
  vitalProxy.scale.set(1.06, 0.9, 1.05);
  bodyPivot.add(vitalProxy);
  tagHitMesh(vitalProxy, animalId, 'vital', hitTargets);

  // Underbelly / rump patch
  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(torsoRad * 0.82, 8, 8),
    bellyMat,
  );
  belly.position.set(0, -torsoRad * 0.24, -torsoLen * 0.05);
  belly.scale.set(0.76, 0.72, 1.32);
  bodyPivot.add(belly);

  if (isBighorn) {
    // Distinct crisp white rump patch
    const rump = new THREE.Mesh(
      new THREE.SphereGeometry(torsoRad * 0.72, 8, 8),
      bellyMat,
    );
    rump.position.set(0, 0.02 * scale, -torsoLen * 0.36);
    rump.scale.set(0.84, 0.88, 0.7);
    bodyPivot.add(rump);
  }

  // Tail (bushy for wolf & fox, stubby for bear/boar/bighorn)
  const tailGeo =
    isWolf || isFox
      ? new THREE.CapsuleGeometry(0.068 * scale, (isFox ? 0.52 : 0.42) * scale, 5, 8)
      : new THREE.ConeGeometry(
          0.06 * scale,
          isBear ? 0.14 * scale : isBoar ? 0.24 * scale : 0.32 * scale,
          6,
        );
  const tail = new THREE.Mesh(
    tailGeo,
    isBoar || isBear ? maneMat : isWolf ? maneMat : isFox ? coatMat : bellyMat,
  );
  tail.position.set(
    0,
    isWolf || isFox ? 0.04 * scale : 0.08 * scale,
    -torsoLen * (isWolf || isFox ? 0.58 : 0.48),
  );
  tail.rotation.x = isWolf || isFox ? Math.PI / 2 - 0.35 : isBoar ? -0.9 : -0.45;
  bodyPivot.add(tail);

  if (isFox) {
    const tailTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.072 * scale, 7, 7),
      bellyMat,
    );
    tailTip.position.set(0, -0.14 * scale, -0.26 * scale);
    tail.add(tailTip);
  }

  // Neck & Head
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, (isBear ? 0.16 : 0.14) * scale, torsoLen * 0.38);
  bodyPivot.add(neckPivot);

  if (ap.hasNeck) {
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(
        (isWolf || isFox ? 0.11 : 0.13) * scale,
        (isMoose ? 0.25 : isWolf || isFox ? 0.16 : 0.21) * scale,
        (isWolf || isFox ? 0.36 : 0.56) * scale,
        9,
      ),
      isElk || isMoose ? maneMat : coatMat,
    );
    neck.position.set(
      0,
      (isWolf || isFox ? 0.14 : 0.22) * scale,
      (isWolf || isFox ? 0.1 : 0.14) * scale,
    );
    neck.rotation.x = isWolf || isFox ? 0.72 : 0.54;
    neck.castShadow = true;
    neckPivot.add(neck);
    tagHitMesh(neck, animalId, 'body', hitTargets);

    if (isMoose) {
      // Hanging moose throat bell (dewlap)
      const bell = new THREE.Mesh(
        new THREE.ConeGeometry(0.06 * scale, 0.28 * scale, 6),
        maneMat,
      );
      bell.position.set(0, 0.1 * scale, 0.22 * scale);
      bell.rotation.x = Math.PI - 0.15;
      neckPivot.add(bell);
    }
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, ap.headOffsetY * scale, ap.headOffsetZ * scale);
  neckPivot.add(headPivot);

  const cranium = new THREE.Mesh(
    new THREE.BoxGeometry(
      (isBear ? 0.32 : isMoose ? 0.26 : isFox ? 0.2 : 0.22) * scale,
      (isBear ? 0.28 : isMoose ? 0.24 : 0.21) * scale,
      (isBear ? 0.34 : isMoose ? 0.32 : 0.28) * scale,
    ),
    isFox ? coatMat : coatMat,
  );
  cranium.castShadow = true;
  headPivot.add(cranium);
  tagHitMesh(cranium, animalId, 'head', hitTargets);

  if (isFox) {
    // Crisp white cheek fur patch
    const cheeks = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * scale, 0.08 * scale, 0.18 * scale),
      bellyMat,
    );
    cheeks.position.set(0, -0.065 * scale, 0.05 * scale);
    headPivot.add(cheeks);
  }

  const snout = new THREE.Mesh(
    new THREE.CylinderGeometry(
      (isBoar ? 0.095 : isBear ? 0.105 : isMoose ? 0.105 : isFox ? 0.042 : isWolf ? 0.052 : 0.065) * scale,
      (isBear ? 0.14 : isMoose ? 0.125 : 0.11) * scale,
      (isBoar || isMoose ? 0.32 : isWolf || isFox ? 0.28 : 0.24) * scale,
      8,
    ),
    isBoar ? maneMat : isBear ? bellyMat : isMoose ? maneMat : coatMat,
  );
  snout.rotation.x = Math.PI / 2 + (isMoose ? 0.24 : 0.15);
  snout.position.set(0, -0.04 * scale, (isMoose ? 0.26 : 0.2) * scale);
  snout.castShadow = true;
  headPivot.add(snout);
  tagHitMesh(snout, animalId, 'head', hitTargets);

  // Nose tip
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(
      (isBoar ? 0.08 : isBear ? 0.065 : isMoose ? 0.07 : isFox ? 0.036 : 0.048) * scale,
      7,
      7,
    ),
    hoofMat,
  );
  nose.position.set(0, -0.055 * scale, (isMoose ? 0.39 : 0.32) * scale);
  headPivot.add(nose);

  // Eyes & Ears
  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.025 * scale, 6, 6),
      eyeMat,
    );
    eye.position.set(
      side * (isBear ? 0.15 : 0.105) * scale,
      0.035 * scale,
      (isBear ? 0.13 : 0.09) * scale,
    );
    headPivot.add(eye);

    if (isBear) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(0.062 * scale, 7, 7),
        maneMat,
      );
      ear.position.set(side * 0.145 * scale, 0.155 * scale, -0.04 * scale);
      headPivot.add(ear);
    } else {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(
          (isFox ? 0.06 : 0.055) * scale,
          (isFox || isWolf ? 0.21 : isMoose ? 0.24 : 0.17) * scale,
          5,
        ),
        isFox ? maneMat : coatMat,
      );
      ear.position.set(side * (isFox ? 0.095 : 0.12) * scale, (isWolf || isFox ? 0.17 : 0.13) * scale, -0.06 * scale);
      ear.rotation.z = isWolf || isFox ? -side * 0.18 : -side * 0.65;
      ear.rotation.x = isWolf || isFox ? 0.12 : -0.25;
      headPivot.add(ear);
    }
  });

  // Species Headgear
  if (isBoar) {
    [-1, 1].forEach((side) => {
      const tusk = new THREE.Mesh(
        new THREE.ConeGeometry(0.024 * scale, 0.16 * scale, 6),
        antlerMat,
      );
      tusk.position.set(side * 0.095 * scale, -0.02 * scale, 0.24 * scale);
      tusk.rotation.z = -side * 0.45;
      tusk.rotation.x = 0.2;
      headPivot.add(tusk);
    });
  } else if (isMoose) {
    buildMoosePaddles(headPivot, antlerMat, scale);
  } else if (isBighorn) {
    buildCurledHorns(headPivot, antlerMat, scale);
  } else if (isElk || species === 'whitetail') {
    buildAntlers(headPivot, antlerMat, scale, isElk ? 4 : 3);
  }

  // 4 Articulated Legs pivoted at shoulder/hip
  const legLen = hipHeight;
  const legThickness = isBear ? 1.55 : isMoose ? 1.15 : isFox ? 0.72 : 1.0;
  const legPositions: [number, number, number][] = [
    [-torsoRad * 0.56, 0, torsoLen * 0.28], // FL
    [torsoRad * 0.56, 0, torsoLen * 0.28], // FR
    [-torsoRad * 0.58, 0, -torsoLen * 0.28], // BL
    [torsoRad * 0.58, 0, -torsoLen * 0.28], // BR
  ];

  const legs = legPositions.map(([lx, ly, lz]) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, ly, lz);

    const upper = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.072 * scale * legThickness,
        0.05 * scale * legThickness,
        legLen * 0.56,
        7,
      ),
      isBear ? maneMat : coatMat,
    );
    upper.position.y = -legLen * 0.28;
    upper.castShadow = true;
    legPivot.add(upper);

    const lower = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.046 * scale * legThickness,
        0.036 * scale * legThickness,
        legLen * 0.44,
        7,
      ),
      isFox ? maneMat : coatMat,
    );
    lower.position.y = -legLen * 0.74;
    lower.castShadow = true;
    legPivot.add(lower);

    const hoof = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.04 * scale * legThickness,
        0.044 * scale * legThickness,
        0.08 * scale,
        7,
      ),
      hoofMat,
    );
    hoof.position.y = -legLen + 0.04 * scale;
    legPivot.add(hoof);

    bodyPivot.add(legPivot);
    return legPivot;
  }) as [THREE.Group, THREE.Group, THREE.Group, THREE.Group];

  // Subtle harvest beacon ring shown only when animal is downed
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.08, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = 0.08;
  beaconRing.visible = false;
  root.add(beaconRing);

  return {
    root,
    bodyPivot,
    neckPivot,
    headPivot,
    tail,
    legs,
    hitTargets,
    beaconRing,
    baseHipHeight: hipHeight,
  };
}

export function createHunterModel(isSoftwareGl: boolean): HunterRig {
  const root = new THREE.Group();
  root.visible = false;

  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x3b4938,
    roughness: 0.85,
    metalness: 0.03,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: 0xd96b18,
    roughness: 0.72,
    metalness: 0.04,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x4b4237,
    roughness: 0.88,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x261c15,
    roughness: 0.62,
    metalness: 0.06,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd2a484,
    roughness: 0.68,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: 0x3a2e25,
    roughness: 0.82,
  });
  const packMat = new THREE.MeshStandardMaterial({
    color: 0x5c4734,
    roughness: 0.8,
  });

  const hipsPivot = new THREE.Group();
  hipsPivot.position.y = 0.88;
  root.add(hipsPivot);

  // Articulated Legs
  const makeLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088, 0.34, 5, 8),
      pantsMat,
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.062, 0.36, 8),
      pantsMat,
    );
    shin.position.y = -0.58;
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.14, 0.23),
      bootMat,
    );
    boot.position.set(0, -0.81, -0.035);
    boot.castShadow = true;
    legPivot.add(boot);

    hipsPivot.add(legPivot);
    return legPivot;
  };

  const leftLeg = makeLeg(-0.125);
  const rightLeg = makeLeg(0.125);

  // Torso
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.04;
  hipsPivot.add(torsoPivot);

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.54, 0.23),
    jacketMat,
  );
  torso.position.y = 0.27;
  torso.castShadow = true;
  torsoPivot.add(torso);

  // Blaze-orange hunting vest
  const vest = new THREE.Mesh(
    new THREE.BoxGeometry(0.415, 0.42, 0.245),
    vestMat,
  );
  vest.position.y = 0.29;
  vest.castShadow = true;
  torsoPivot.add(vest);

  // Field backpack & bedroll
  const packGroup = new THREE.Group();
  torsoPivot.add(packGroup);

  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.38, 0.14),
    packMat,
  );
  backpack.position.set(0, 0.29, 0.18);
  backpack.castShadow = true;
  packGroup.add(backpack);

  const bedroll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.32, 8),
    jacketMat,
  );
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.5, 0.18);
  packGroup.add(bedroll);

  // Head + Felt Ranger Hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.63, 0);
  torsoPivot.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 10, 10),
    skinMat,
  );
  head.position.y = 0.08;
  head.castShadow = true;
  headGroup.add(head);

  const hatBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14),
    hatMat,
  );
  hatBrim.position.y = 0.17;
  hatBrim.castShadow = true;
  headGroup.add(hatBrim);

  const hatCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.14, 0.12, 12),
    hatMat,
  );
  hatCrown.position.y = 0.23;
  hatCrown.castShadow = true;
  headGroup.add(hatCrown);

  // Arms + Third-Person Rifle Rig
  const armsPivot = new THREE.Group();
  armsPivot.position.set(0, 0.46, -0.02);
  torsoPivot.add(armsPivot);

  const rightArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.056, 0.36, 4, 8),
    jacketMat,
  );
  rightArm.rotation.x = Math.PI / 2.4;
  rightArm.position.set(0.22, -0.05, -0.18);
  rightArm.castShadow = true;
  armsPivot.add(rightArm);

  const leftArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.054, 0.42, 4, 8),
    jacketMat,
  );
  leftArm.rotation.x = Math.PI / 2.2;
  leftArm.rotation.z = -0.35;
  leftArm.position.set(-0.14, -0.07, -0.26);
  leftArm.castShadow = true;
  armsPivot.add(leftArm);

  const rifle = createHuntingRifle(isSoftwareGl);
  rifle.group.scale.setScalar(1.06);
  rifle.group.position.set(0.15, -0.04, -0.32);
  rifle.group.rotation.set(0.02, 0.04, 0);
  armsPivot.add(rifle.group);

  const crossbow = createCrossbow();
  crossbow.group.scale.setScalar(1.06);
  crossbow.group.position.set(0.14, -0.05, -0.32);
  crossbow.group.rotation.set(0.02, 0.04, 0);
  crossbow.group.visible = false;
  armsPivot.add(crossbow.group);

  const blowgun = createBlowgun();
  blowgun.group.scale.setScalar(1.04);
  blowgun.group.position.set(0.12, -0.02, -0.24);
  blowgun.group.rotation.set(0.02, 0.04, 0);
  blowgun.group.visible = false;
  armsPivot.add(blowgun.group);

  const fishingRod = createFishingRod();
  fishingRod.group.scale.setScalar(1.05);
  fishingRod.group.position.set(0.16, -0.04, -0.28);
  fishingRod.group.rotation.set(0.18, 0.02, 0);
  fishingRod.group.visible = false;
  armsPivot.add(fishingRod.group);

  return {
    root,
    hipsPivot,
    torsoPivot,
    headGroup,
    armsPivot,
    packGroup,
    leftLeg,
    rightLeg,
    rifle,
    crossbow,
    blowgun,
    fishingRod,
  };
}

export interface PoacherRig {
  root: THREE.Group;
  hipsPivot: THREE.Group;
  torsoPivot: THREE.Group;
  armsPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  muzzleFlash: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
  hitTargets: THREE.Object3D[];
}

export function createPoacherModel(
  id: string,
  isSoftwareGl: boolean,
): PoacherRig {
  const root = new THREE.Group();

  const coatMat = new THREE.MeshStandardMaterial({
    color: 0x26211e,
    roughness: 0.88,
    metalness: 0.04,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0x4b4238,
    roughness: 0.85,
  });
  const redBandMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.72,
    metalness: 0.05,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x332c26,
    roughness: 0.9,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x1d1612,
    roughness: 0.65,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc99674,
    roughness: 0.7,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: 0x2b1d14,
    roughness: 0.86,
  });

  const hitTargets: THREE.Object3D[] = [];
  const tagHit = (mesh: THREE.Mesh, zone: HitZone) => {
    mesh.userData.poacherId = id;
    mesh.userData.hitZone = zone;
    hitTargets.push(mesh);
  };

  const hipsPivot = new THREE.Group();
  hipsPivot.position.y = 0.88;
  root.add(hipsPivot);

  const makeLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0, 0);

    const thigh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.088, 0.34, 5, 8),
      pantsMat,
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    tagHit(thigh, 'body');
    legPivot.add(thigh);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.062, 0.36, 8),
      pantsMat,
    );
    shin.position.y = -0.58;
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.14, 0.23),
      bootMat,
    );
    boot.position.set(0, -0.81, -0.035);
    boot.castShadow = true;
    legPivot.add(boot);

    hipsPivot.add(legPivot);
    return legPivot;
  };

  const leftLeg = makeLeg(-0.125);
  const rightLeg = makeLeg(0.125);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.04;
  hipsPivot.add(torsoPivot);

  // Dark rugged duster / coat torso
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.56, 0.24),
    coatMat,
  );
  torso.position.y = 0.28;
  torso.castShadow = true;
  tagHit(torso, 'body');
  torsoPivot.add(torso);

  // Inner shirt strip
  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.48, 0.25),
    shirtMat,
  );
  shirt.position.y = 0.29;
  torsoPivot.add(shirt);

  // Bold crimson outlaw bandana
  const bandana = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.11, 0.27),
    redBandMat,
  );
  bandana.position.set(0, 0.54, 0);
  torsoPivot.add(bandana);

  // Coat tail
  const coatTail = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.26, 0.22),
    coatMat,
  );
  coatTail.position.set(0, -0.04, 0.03);
  coatTail.castShadow = true;
  torsoPivot.add(coatTail);

  // Head + Distinctive Wide-Brim Cowboy Hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.65, 0);
  torsoPivot.add(headGroup);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.132, 10, 10),
    skinMat,
  );
  head.position.y = 0.08;
  head.castShadow = true;
  tagHit(head, 'head');
  headGroup.add(head);

  // Lower-face bandana mask
  const mask = new THREE.Mesh(
    new THREE.CylinderGeometry(0.135, 0.115, 0.1, 10),
    redBandMat,
  );
  mask.position.set(0, 0.03, -0.01);
  headGroup.add(mask);

  // Curved wide-brim cowboy hat
  const hatBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.31, 0.34, 0.024, 16),
    hatMat,
  );
  hatBrim.scale.set(1.08, 1, 1.18);
  hatBrim.position.y = 0.18;
  hatBrim.castShadow = true;
  tagHit(hatBrim, 'head');
  headGroup.add(hatBrim);

  // Red cowboy hatband
  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.148, 0.156, 0.042, 12),
    redBandMat,
  );
  hatBand.position.y = 0.21;
  headGroup.add(hatBand);

  const hatCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.145, 0.15, 12),
    hatMat,
  );
  hatCrown.scale.set(0.95, 1, 1.14);
  hatCrown.position.y = 0.275;
  hatCrown.castShadow = true;
  tagHit(hatCrown, 'head');
  headGroup.add(hatCrown);

  // Slight front-to-back crease on crown
  const crease = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.03, 0.24),
    coatMat,
  );
  crease.position.y = 0.345;
  headGroup.add(crease);

  // Arms + Rifle Rig
  const armsPivot = new THREE.Group();
  armsPivot.position.set(0, 0.46, -0.02);
  torsoPivot.add(armsPivot);

  const rightArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.056, 0.36, 4, 8),
    coatMat,
  );
  rightArm.rotation.x = Math.PI / 2.4;
  rightArm.position.set(0.22, -0.05, -0.18);
  rightArm.castShadow = true;
  armsPivot.add(rightArm);

  const leftArm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.054, 0.42, 4, 8),
    coatMat,
  );
  leftArm.rotation.x = Math.PI / 2.2;
  leftArm.rotation.z = -0.35;
  leftArm.position.set(-0.14, -0.07, -0.26);
  leftArm.castShadow = true;
  armsPivot.add(leftArm);

  const rifle = createHuntingRifle(isSoftwareGl);
  rifle.group.scale.setScalar(1.06);
  rifle.group.position.set(0.15, -0.04, -0.32);
  rifle.group.rotation.set(0.02, 0.04, 0);
  armsPivot.add(rifle.group);

  // Dedicated muzzle flash & world anchor for poacher shots
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0.15, 0.0, -1.16);
  armsPivot.add(muzzlePoint);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const muzzleFlash = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.42),
    flashMat,
  );
  muzzleFlash.position.copy(muzzlePoint.position);
  armsPivot.add(muzzleFlash);

  return {
    root,
    hipsPivot,
    torsoPivot,
    armsPivot,
    leftLeg,
    rightLeg,
    muzzleFlash,
    muzzlePoint,
    hitTargets,
  };
}

export function createMountedBust(
  species: SpeciesId,
  trophyFactor = 1.0,
): THREE.Group {
  const bust = new THREE.Group();
  const ap = getSpeciesAppearance(
    species,
    THREE.MathUtils.clamp(trophyFactor, 0.9, 1.25),
  );
  const isElk = species === 'elk';
  const isBoar = species === 'boar';
  const isMoose = species === 'moose';
  const isBear = species === 'bear';
  const isWolf = species === 'wolf';
  const isBighorn = species === 'bighorn';
  const isFox = species === 'fox';

  const scale =
    (isMoose ? 1.18 : isElk ? 1.14 : isBear ? 1.12 : isBoar ? 0.86 : isFox ? 0.82 : isWolf ? 0.92 : 0.96) *
    THREE.MathUtils.clamp(trophyFactor, 0.9, 1.25);

  const coatMat = new THREE.MeshStandardMaterial({
    color: ap.coatColor,
    roughness: 0.82,
  });
  const maneMat = new THREE.MeshStandardMaterial({
    color: ap.maneColor,
    roughness: 0.88,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: ap.bellyColor,
    roughness: 0.85,
  });
  const antlerMat = new THREE.MeshStandardMaterial({
    color: ap.antlerColor,
    roughness: 0.48,
    metalness: 0.06,
  });
  const noseMat = new THREE.MeshStandardMaterial({
    color: 0x1a1715,
    roughness: 0.4,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x101010,
    roughness: 0.12,
    metalness: 0.25,
  });

  const shoulder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 0.34 * scale, 10),
    isElk || isBoar || isMoose || isBear || isWolf ? maneMat : coatMat,
  );
  shoulder.rotation.x = Math.PI / 2.25;
  shoulder.position.set(0, -0.05 * scale, 0.14 * scale);
  shoulder.castShadow = true;
  bust.add(shoulder);

  if (ap.hasNeck) {
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12 * scale, 0.19 * scale, 0.42 * scale, 10),
      isElk || isMoose ? maneMat : coatMat,
    );
    neck.rotation.x = 0.56;
    neck.position.set(0, 0.11 * scale, 0.28 * scale);
    neck.castShadow = true;
    bust.add(neck);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(
    0,
    isBoar || isBear ? 0.04 * scale : 0.28 * scale,
    isBoar || isBear ? 0.28 * scale : 0.42 * scale,
  );
  bust.add(headPivot);

  const cranium = new THREE.Mesh(
    new THREE.BoxGeometry(
      (isBear ? 0.3 : isMoose ? 0.26 : 0.22) * scale,
      (isBear ? 0.26 : 0.21) * scale,
      (isBear ? 0.32 : 0.28) * scale,
    ),
    coatMat,
  );
  cranium.castShadow = true;
  headPivot.add(cranium);

  if (isFox) {
    const cheeks = new THREE.Mesh(
      new THREE.BoxGeometry(0.24 * scale, 0.08 * scale, 0.18 * scale),
      bellyMat,
    );
    cheeks.position.set(0, -0.065 * scale, 0.05 * scale);
    headPivot.add(cheeks);
  }

  const snout = new THREE.Mesh(
    new THREE.CylinderGeometry(
      (isBoar ? 0.095 : isBear ? 0.1 : isMoose ? 0.1 : isFox ? 0.042 : isWolf ? 0.052 : 0.065) * scale,
      (isBear ? 0.13 : isMoose ? 0.12 : 0.11) * scale,
      (isBoar || isMoose ? 0.3 : isWolf || isFox ? 0.28 : 0.24) * scale,
      8,
    ),
    isBoar || isMoose ? maneMat : isBear ? bellyMat : coatMat,
  );
  snout.rotation.x = Math.PI / 2 + 0.14;
  snout.position.set(0, -0.04 * scale, 0.2 * scale);
  snout.castShadow = true;
  headPivot.add(snout);

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(
      (isBoar ? 0.08 : isBear ? 0.062 : isMoose ? 0.068 : isFox ? 0.036 : 0.048) * scale,
      7,
      7,
    ),
    noseMat,
  );
  nose.position.set(0, -0.055 * scale, 0.32 * scale);
  headPivot.add(nose);

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.024 * scale, 6, 6),
      eyeMat,
    );
    eye.position.set(
      side * (isBear ? 0.14 : 0.105) * scale,
      0.03 * scale,
      0.09 * scale,
    );
    headPivot.add(eye);

    if (isBear) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(0.06 * scale, 7, 7),
        maneMat,
      );
      ear.position.set(side * 0.14 * scale, 0.15 * scale, -0.04 * scale);
      headPivot.add(ear);
    } else {
      const ear = new THREE.Mesh(
        new THREE.ConeGeometry(0.055 * scale, (isWolf || isFox ? 0.21 : 0.17) * scale, 5),
        isFox ? maneMat : coatMat,
      );
      ear.position.set(side * (isFox ? 0.095 : 0.12) * scale, (isWolf || isFox ? 0.165 : 0.13) * scale, -0.06 * scale);
      ear.rotation.z = isWolf || isFox ? -side * 0.18 : -side * 0.65;
      ear.rotation.x = isWolf || isFox ? 0.12 : -0.25;
      headPivot.add(ear);
    }
  });

  if (isBoar) {
    [-1, 1].forEach((side) => {
      const tusk = new THREE.Mesh(
        new THREE.ConeGeometry(0.024 * scale, 0.17 * scale, 6),
        antlerMat,
      );
      tusk.position.set(side * 0.095 * scale, -0.02 * scale, 0.24 * scale);
      tusk.rotation.z = -side * 0.45;
      tusk.rotation.x = 0.2;
      headPivot.add(tusk);
    });
  } else if (isMoose) {
    buildMoosePaddles(headPivot, antlerMat, scale * 0.9);
  } else if (isBighorn) {
    buildCurledHorns(headPivot, antlerMat, scale);
  } else if (isElk || species === 'whitetail') {
    buildAntlers(headPivot, antlerMat, scale, isElk ? 4 : 3);
  }

  return bust;
}

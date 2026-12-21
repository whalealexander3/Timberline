import * as THREE from 'three';
import { ObstacleCollider } from './environment';
import { createCrossbow, createHuntingRifle } from './models';
import {
  CAMP_SAFEZONE_CENTER,
  CAMP_SAFEZONE_RADIUS,
  groundHeightAt,
} from './terrain';
import { NpcId, TimeOfDay } from './types';

export interface OutpostNpc {
  id: NpcId;
  name: string;
  role: string;
  kind: 'shop' | 'npc';
  prompt: string;
  pos: THREE.Vector3;
  interactPos: THREE.Vector3;
  interactRadius: number;
  root: THREE.Group;
  headGroup: THREE.Group;
  torsoPivot: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  labelSprite: THREE.Sprite;
  baseYaw: number;
  currentYaw: number;
  patrolFrom?: THREE.Vector3;
  patrolTo?: THREE.Vector3;
  patrolT: number;
  patrolDir: 1 | -1;
  patrolPause: number;
  flinchTimer: number;
}

export interface OutpostHandle {
  group: THREE.Group;
  colliders: ObstacleCollider[];
  raycastBlockers: THREE.Object3D[];
  shopPos: THREE.Vector3;
  npcs: OutpostNpc[];
  update: (
    elapsed: number,
    delta: number,
    playerPos: THREE.Vector3,
    tod: TimeOfDay,
  ) => void;
  reactNearShot: (playerPos: THREE.Vector3) => void;
}

function createSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3b2415';
  ctx.fillRect(0, 0, 512, 160);

  // Subtle plank grain
  for (let y = 0; y < 160; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(20, 10, 4, 0.25)' : 'rgba(110, 68, 36, 0.14)';
    ctx.fillRect(0, y, 512, 2);
  }

  ctx.strokeStyle = '#c89b54';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#f4ead2';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 62);

  ctx.fillStyle = '#e6a84c';
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillText(subtitle, 256, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNpcNameplate(name: string, role: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(14, 18, 15, 0.88)';
  ctx.fillRect(8, 8, 344, 68);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(8, 8, 344, 68);

  ctx.fillStyle = '#f4f1ea';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 180, 31);

  ctx.fillStyle = '#f59e0b';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(role, 180, 58);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.65, 0.38, 1);
  sprite.position.set(0, 2.18, 0);
  return sprite;
}

function buildNpcRig(opts: {
  name: string;
  role: string;
  shirtColor: number;
  pantsColor: number;
  vestColor?: number;
  hatStyle: 'ranger' | 'beanie' | 'cap';
  hatColor: number;
  hasApron?: boolean;
  hasBinoculars?: boolean;
  hasStaff?: boolean;
}): {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  labelSprite: THREE.Sprite;
} {
  const root = new THREE.Group();

  const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsColor, roughness: 0.88 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x261c14, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4a483, roughness: 0.68 });
  const hatMat = new THREE.MeshStandardMaterial({ color: opts.hatColor, roughness: 0.82 });

  const hipsPivot = new THREE.Group();
  hipsPivot.position.y = 0.86;
  root.add(hipsPivot);

  const makeLeg = (xOff: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.32, 4, 8), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    leg.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.35, 8), pantsMat);
    shin.position.y = -0.56;
    shin.castShadow = true;
    leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.13, 0.22), bootMat);
    boot.position.set(0, -0.79, 0.03);
    boot.castShadow = true;
    leg.add(boot);
    hipsPivot.add(leg);
    return leg;
  };

  const leftLeg = makeLeg(-0.12);
  const rightLeg = makeLeg(0.12);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.04;
  hipsPivot.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.54, 0.22), shirtMat);
  torso.position.y = 0.27;
  torso.castShadow = true;
  torsoPivot.add(torso);

  if (opts.vestColor !== undefined) {
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.41, 0.42, 0.235),
      new THREE.MeshStandardMaterial({ color: opts.vestColor, roughness: 0.82 }),
    );
    vest.position.y = 0.28;
    vest.castShadow = true;
    torsoPivot.add(vest);
  }

  if (opts.hasApron) {
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x7d5a38, roughness: 0.86 });
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.58, 0.04), apronMat);
    apron.position.set(0, 0.12, 0.12);
    apron.castShadow = true;
    torsoPivot.add(apron);
  }

  // Head + Hat
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);
  torsoPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), skinMat);
  head.position.y = 0.08;
  head.castShadow = true;
  headGroup.add(head);

  if (opts.hatStyle === 'ranger') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14), hatMat);
    brim.position.y = 0.16;
    headGroup.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.12, 12), hatMat);
    crown.position.y = 0.22;
    headGroup.add(crown);
  } else if (opts.hatStyle === 'beanie') {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
      hatMat,
    );
    dome.position.y = 0.12;
    headGroup.add(dome);
  } else {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hatMat,
    );
    capDome.position.y = 0.125;
    headGroup.add(capDome);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.12), hatMat);
    visor.position.set(0, 0.12, 0.12);
    headGroup.add(visor);
  }

  // Arms
  const makeArm = (xOff: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(xOff, 0.49, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.36, 4, 8), shirtMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 7, 7), skinMat);
    hand.position.y = -0.43;
    pivot.add(hand);
    torsoPivot.add(pivot);
    return pivot;
  };

  const leftArm = makeArm(-0.255);
  const rightArm = makeArm(0.255);

  if (opts.hasBinoculars) {
    const binoMat = new THREE.MeshStandardMaterial({
      color: 0x222629,
      roughness: 0.35,
      metalness: 0.7,
    });
    const bino = new THREE.Group();
    bino.position.set(0, -0.44, 0.06);
    [-0.028, 0.028].forEach((bx) => {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.12, 8), binoMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.x = bx;
      bino.add(barrel);
    });
    rightArm.add(bino);
  }

  if (opts.hasStaff) {
    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 1.48, 7),
      new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.85 }),
    );
    staff.position.set(0, -0.2, 0.12);
    staff.rotation.x = 0.18;
    staff.castShadow = true;
    rightArm.add(staff);
  }

  const labelSprite = createNpcNameplate(opts.name, opts.role);
  root.add(labelSprite);

  return {
    root,
    torsoPivot,
    headGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    labelSprite,
  };
}

export function buildOutpost(isSoftwareGl: boolean): OutpostHandle {
  const group = new THREE.Group();
  const colliders: ObstacleCollider[] = [];
  const raycastBlockers: THREE.Object3D[] = [];

  const shopX = 22.0;
  const shopZ = 8.2;
  const shopY = groundHeightAt(shopX, shopZ);
  const shopYaw = Math.atan2(26 - shopX, 16 - shopZ); // Faces spawn overlook (26, 16)

  const shopPos = new THREE.Vector3(shopX, shopY, shopZ);
  const shopGroup = new THREE.Group();
  shopGroup.position.copy(shopPos);
  shopGroup.rotation.y = shopYaw;
  group.add(shopGroup);

  // Materials
  const logMat = new THREE.MeshStandardMaterial({ color: 0x5a3b24, roughness: 0.88 });
  const plankMat = new THREE.MeshStandardMaterial({ color: 0x734e30, roughness: 0.84 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3f2818, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x2f3a2f, roughness: 0.82 });
  const canvasMat = new THREE.MeshStandardMaterial({
    color: 0xc2aa82,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x86633c, roughness: 0.8 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x626460, roughness: 0.92, flatShading: true });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x232629, roughness: 0.42, metalness: 0.78 });

  const registerBlocker = (mesh: THREE.Object3D, kind: 'wood' | 'stone' = 'wood') => {
    mesh.userData.surfaceKind = kind;
    raycastBlockers.push(mesh);
  };

  // Timber deck floor + front step
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 3.6), darkWoodMat);
  deck.position.set(0, 0.11, 0);
  deck.castShadow = !isSoftwareGl;
  deck.receiveShadow = true;
  shopGroup.add(deck);
  registerBlocker(deck, 'wood');

  const frontStep = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.65), plankMat);
  frontStep.position.set(0, 0.06, 2.05);
  frontStep.receiveShadow = true;
  shopGroup.add(frontStep);

  // Corner timber posts
  [
    [-2.15, -1.55],
    [2.15, -1.55],
    [-2.15, 1.55],
    [2.15, 1.55],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.65, 8), logMat);
    post.position.set(px, 1.52, pz);
    post.castShadow = !isSoftwareGl;
    shopGroup.add(post);
    registerBlocker(post, 'wood');
  });

  // Back wall & half side walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.45, 0.16), plankMat);
  backWall.position.set(0, 1.44, -1.56);
  backWall.castShadow = !isSoftwareGl;
  backWall.receiveShadow = true;
  shopGroup.add(backWall);
  registerBlocker(backWall, 'wood');

  [-2.15, 2.15].forEach((sx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.25, 3.15), plankMat);
    sideWall.position.set(sx, 0.84, 0);
    sideWall.castShadow = !isSoftwareGl;
    sideWall.receiveShadow = true;
    shopGroup.add(sideWall);
    registerBlocker(sideWall, 'wood');
  });

  // Front shop counter
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.96, 0.56), plankMat);
  counterBase.position.set(0, 0.7, 1.05);
  counterBase.castShadow = !isSoftwareGl;
  counterBase.receiveShadow = true;
  shopGroup.add(counterBase);
  registerBlocker(counterBase, 'wood');

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.1, 0.72), darkWoodMat);
  counterTop.position.set(0, 1.22, 1.08);
  counterTop.castShadow = !isSoftwareGl;
  counterTop.receiveShadow = true;
  shopGroup.add(counterTop);
  registerBlocker(counterTop, 'wood');

  // Pitched timber roof + canvas awning overhang
  [-1, 1].forEach((side) => {
    const roofSlope = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.14, 4.35), roofMat);
    roofSlope.position.set(side * 1.25, 3.05, 0.1);
    roofSlope.rotation.z = -side * 0.34;
    roofSlope.castShadow = !isSoftwareGl;
    roofSlope.receiveShadow = true;
    shopGroup.add(roofSlope);
    registerBlocker(roofSlope, 'wood');
  });

  const awning = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.05, 1.15), canvasMat);
  awning.position.set(0, 2.38, 1.98);
  awning.rotation.x = 0.28;
  awning.castShadow = !isSoftwareGl;
  shopGroup.add(awning);

  // Wooden Outfitter Signboard
  const signMat = new THREE.MeshStandardMaterial({
    map: createSignTexture('TIMBERLINE OUTFITTER', 'GEAR · AMMO · FIELD SUPPLIES'),
    roughness: 0.65,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.68, 0.08), signMat);
  signBoard.position.set(0, 2.86, 1.68);
  shopGroup.add(signBoard);
  registerBlocker(signBoard, 'wood');

  // Display Rifle & Crossbow mounted on back wall rack
  const displayRifle = createHuntingRifle(isSoftwareGl);
  displayRifle.group.scale.setScalar(1.35);
  displayRifle.group.position.set(-0.55, 1.85, -1.4);
  displayRifle.group.rotation.set(0, Math.PI / 2, 0.08);
  shopGroup.add(displayRifle.group);

  const displayCrossbow = createCrossbow();
  displayCrossbow.group.scale.setScalar(1.28);
  displayCrossbow.group.position.set(0.75, 1.82, -1.38);
  displayCrossbow.group.rotation.set(0, Math.PI / 2, -0.05);
  shopGroup.add(displayCrossbow.group);

  // Ammo crates & barrels beside counter
  [
    [-1.7, 0.5, 1.95, 0.62],
    [-1.65, 1.02, 1.92, 0.44],
    [1.75, 0.48, 1.9, 0.58],
  ].forEach(([cx, cy, cz, sz]) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(sz, sz * 0.8, sz), crateMat);
    crate.position.set(cx, cy, cz);
    crate.rotation.y = cx * 0.25;
    crate.castShadow = !isSoftwareGl;
    crate.receiveShadow = true;
    shopGroup.add(crate);
    registerBlocker(crate, 'wood');
  });

  // Warm Hanging Lantern
  const lanternBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd27d }),
  );
  lanternBulb.position.set(1.45, 2.25, 1.45);
  shopGroup.add(lanternBulb);

  const lanternCage = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.24, 6), ironMat);
  lanternCage.position.set(1.45, 2.34, 1.45);
  shopGroup.add(lanternCage);

  let lanternLight: THREE.PointLight | null = null;
  if (!isSoftwareGl) {
    lanternLight = new THREE.PointLight(0xffb454, 4.2, 13, 1.6);
    lanternLight.position.set(1.45, 2.15, 1.55);
    shopGroup.add(lanternLight);
  }

  // Shop colliders in world space
  const addShopCollider = (lx: number, lz: number, radius: number) => {
    const wp = new THREE.Vector3(lx, 0, lz)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), shopYaw)
      .add(shopPos);
    colliders.push({ x: wp.x, z: wp.z, radius });
  };
  addShopCollider(-1.4, -0.5, 1.55);
  addShopCollider(1.4, -0.5, 1.55);
  addShopCollider(0, 0.85, 1.45);
  addShopCollider(-1.7, 1.9, 0.6);
  addShopCollider(1.75, 1.9, 0.55);

  // --- Campfire & Log Bench near Spawn ---
  const fireX = 27.4;
  const fireZ = 11.4;
  const fireY = groundHeightAt(fireX, fireZ);
  const fireGroup = new THREE.Group();
  fireGroup.position.set(fireX, fireY, fireZ);
  group.add(fireGroup);

  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat);
    stone.position.set(Math.cos(ang) * 0.72, 0.1, Math.sin(ang) * 0.72);
    stone.scale.set(1.1, 0.65, 1.1);
    fireGroup.add(stone);
    registerBlocker(stone, 'stone');
  }
  colliders.push({ x: fireX, z: fireZ, radius: 0.9 });

  for (let i = 0; i < 3; i++) {
    const fireLog = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.95, 6), darkWoodMat);
    fireLog.position.set(0, 0.11, 0);
    fireLog.rotation.z = Math.PI / 2 - 0.18;
    fireLog.rotation.y = (i * Math.PI) / 3;
    fireGroup.add(fireLog);
  }

  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8c28, transparent: true, opacity: 0.9 });
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.68, 6), flameMat);
  flameOuter.position.y = 0.36;
  fireGroup.add(flameOuter);

  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.44, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe484 }),
  );
  flameInner.position.y = 0.28;
  fireGroup.add(flameInner);

  let fireLight: THREE.PointLight | null = null;
  if (!isSoftwareGl) {
    fireLight = new THREE.PointLight(0xff8e36, 3.8, 12, 1.7);
    fireLight.position.set(0, 0.75, 0);
    fireGroup.add(fireLight);
  }

  const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.2, 8), logMat);
  bench.rotation.z = Math.PI / 2;
  bench.rotation.y = -0.65;
  bench.position.set(1.35, 0.2, -1.15);
  bench.castShadow = !isSoftwareGl;
  fireGroup.add(bench);
  registerBlocker(bench, 'wood');
  colliders.push({ x: fireX + 1.35, z: fireZ - 1.15, radius: 0.75 });

  // --- NPCs ---
  const npcs: OutpostNpc[] = [];

  // 1. Boone — Shopkeeper behind the Outfitter counter
  const booneWorldPos = new THREE.Vector3(0, 0.18, 0.12)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), shopYaw)
    .add(shopPos);
  const booneTriggerPos = new THREE.Vector3(0, 0, 2.05)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), shopYaw)
    .add(shopPos);
  const booneRig = buildNpcRig({
    name: 'Boone',
    role: 'Outfitter · Shop [F]',
    shirtColor: 0x7c2d23,
    pantsColor: 0x353b40,
    hatStyle: 'ranger',
    hatColor: 0x423022,
    hasApron: true,
  });
  booneRig.root.position.copy(booneWorldPos);
  booneRig.root.rotation.y = shopYaw;
  group.add(booneRig.root);
  npcs.push({
    id: 'boone',
    name: 'Boone',
    role: 'Outfitter',
    kind: 'shop',
    prompt: 'Open Hunting Shop',
    pos: booneWorldPos.clone(),
    interactPos: booneTriggerPos,
    interactRadius: 3.9,
    ...booneRig,
    baseYaw: shopYaw,
    currentYaw: shopYaw,
    patrolT: 0,
    patrolDir: 1,
    patrolPause: 0,
    flinchTimer: 0,
  });

  // 2. Maeve — Valley Scout overlooking river & bridges
  const maeveX = 21.4;
  const maeveZ = 18.4;
  const maevePos = new THREE.Vector3(maeveX, groundHeightAt(maeveX, maeveZ), maeveZ);
  const maeveYaw = -Math.PI * 0.55; // Facing west toward valley creek
  const maeveRig = buildNpcRig({
    name: 'Maeve',
    role: 'Valley Scout · Intel [F]',
    shirtColor: 0x3b4d3b,
    pantsColor: 0x3b352c,
    vestColor: 0xc26d27,
    hatStyle: 'beanie',
    hatColor: 0xd97706,
    hasBinoculars: true,
  });
  maeveRig.root.position.copy(maevePos);
  maeveRig.root.rotation.y = maeveYaw;
  group.add(maeveRig.root);
  colliders.push({ x: maeveX, z: maeveZ, radius: 0.48 });
  npcs.push({
    id: 'maeve',
    name: 'Maeve',
    role: 'Valley Scout',
    kind: 'npc',
    prompt: 'Ask Maeve for Valley Intel',
    pos: maevePos.clone(),
    interactPos: maevePos.clone(),
    interactRadius: 3.6,
    ...maeveRig,
    baseYaw: maeveYaw,
    currentYaw: maeveYaw,
    patrolT: 0,
    patrolDir: 1,
    patrolPause: 0,
    flinchTimer: 0,
  });

  // 3. Old Hank — Patrolling Trail Guide near overlook edge
  const hankFrom = new THREE.Vector3(24.6, groundHeightAt(24.6, 13.4), 13.4);
  const hankTo = new THREE.Vector3(19.6, groundHeightAt(19.6, 14.6), 14.6);
  const hankStart = hankFrom.clone().lerp(hankTo, 0.35);
  const hankYaw = Math.atan2(hankTo.x - hankFrom.x, hankTo.z - hankFrom.z);
  const hankRig = buildNpcRig({
    name: 'Old Hank',
    role: 'Trail Guide · Talk [F]',
    shirtColor: 0x4b5663,
    pantsColor: 0x443b30,
    vestColor: 0x5d432c,
    hatStyle: 'cap',
    hatColor: 0x4b483d,
    hasStaff: true,
  });
  hankRig.root.position.copy(hankStart);
  hankRig.root.rotation.y = hankYaw;
  group.add(hankRig.root);
  npcs.push({
    id: 'hank',
    name: 'Old Hank',
    role: 'Trail Guide',
    kind: 'npc',
    prompt: 'Talk to Old Hank',
    pos: hankStart,
    interactPos: hankStart,
    interactRadius: 3.6,
    ...hankRig,
    baseYaw: hankYaw,
    currentYaw: hankYaw,
    patrolFrom: hankFrom,
    patrolTo: hankTo,
    patrolT: 0.35,
    patrolDir: 1,
    patrolPause: 0,
    flinchTimer: 0,
  });

  // --- Camp Safezone Glowing Blue Circle Border ---
  const safezoneUniforms = {
    uTime: { value: 0 },
  };
  const szSegs = 128;
  const cx = CAMP_SAFEZONE_CENTER.x;
  const cz = CAMP_SAFEZONE_CENTER.z;
  const rBase = CAMP_SAFEZONE_RADIUS;

  // 1. Crisp terrain-hugging bright blue ground ring ribbon
  const ringHalfW = 0.24;
  const ringPositions = new Float32Array((szSegs + 1) * 2 * 3);
  const ringIndices: number[] = [];
  for (let i = 0; i <= szSegs; i++) {
    const ang = (i / szSegs) * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const ix = cx + cosA * (rBase - ringHalfW);
    const iz = cz + sinA * (rBase - ringHalfW);
    const ox = cx + cosA * (rBase + ringHalfW);
    const oz = cz + sinA * (rBase + ringHalfW);
    const baseIdx = i * 6;
    ringPositions[baseIdx] = ix;
    ringPositions[baseIdx + 1] = groundHeightAt(ix, iz) + 0.08;
    ringPositions[baseIdx + 2] = iz;
    ringPositions[baseIdx + 3] = ox;
    ringPositions[baseIdx + 4] = groundHeightAt(ox, oz) + 0.08;
    ringPositions[baseIdx + 5] = oz;
    if (i < szSegs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      ringIndices.push(a, c, b, b, c, d);
    }
  }
  const groundRingGeo = new THREE.BufferGeometry();
  groundRingGeo.setAttribute('position', new THREE.BufferAttribute(ringPositions, 3));
  groundRingGeo.setIndex(ringIndices);
  const groundRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const groundRingMesh = new THREE.Mesh(groundRingGeo, groundRingMat);
  groundRingMesh.name = 'campSafezoneGroundRing';
  groundRingMesh.renderOrder = 3;
  group.add(groundRingMesh);

  // 2. Translucent animated blue perimeter energy curtain wall
  const wallHeight = 2.6;
  const wallPositions = new Float32Array((szSegs + 1) * 2 * 3);
  const wallUvs = new Float32Array((szSegs + 1) * 2 * 2);
  const wallIndices: number[] = [];
  for (let i = 0; i <= szSegs; i++) {
    const u = i / szSegs;
    const ang = u * Math.PI * 2;
    const wx = cx + Math.cos(ang) * rBase;
    const wz = cz + Math.sin(ang) * rBase;
    const gy = groundHeightAt(wx, wz) + 0.02;
    const pIdx = i * 6;
    wallPositions[pIdx] = wx;
    wallPositions[pIdx + 1] = gy;
    wallPositions[pIdx + 2] = wz;
    wallPositions[pIdx + 3] = wx;
    wallPositions[pIdx + 4] = gy + wallHeight;
    wallPositions[pIdx + 5] = wz;
    const uvIdx = i * 4;
    wallUvs[uvIdx] = u * 24;
    wallUvs[uvIdx + 1] = 0;
    wallUvs[uvIdx + 2] = u * 24;
    wallUvs[uvIdx + 3] = 1;
    if (i < szSegs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      wallIndices.push(a, c, b, b, c, d);
    }
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.BufferAttribute(wallPositions, 3));
  wallGeo.setAttribute('uv', new THREE.BufferAttribute(wallUvs, 2));
  wallGeo.setIndex(wallIndices);
  const wallMat = new THREE.ShaderMaterial({
    uniforms: safezoneUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float fadeUp = pow(1.0 - vUv.y, 1.9);
        float baseBand = smoothstep(0.14, 0.0, vUv.y) * 0.55;
        float wave = 0.72 + 0.28 * sin(vUv.x * 6.2831 - uTime * 2.2);
        float scan = 0.85 + 0.15 * sin(vUv.y * 28.0 - uTime * 3.8);
        vec3 col = mix(vec3(0.06, 0.56, 0.98), vec3(0.45, 0.88, 1.0), baseBand + fadeUp * 0.35);
        float alpha = (fadeUp * 0.28 + baseBand * 0.48) * wave * scan;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.name = 'campSafezoneWall';
  wallMesh.renderOrder = 4;
  group.add(wallMesh);

  // 3. Elevated glowing rim thread for crisp visibility from a distance
  const rimPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= szSegs; i++) {
    const ang = (i / szSegs) * Math.PI * 2;
    const rx = cx + Math.cos(ang) * rBase;
    const rz = cz + Math.sin(ang) * rBase;
    rimPoints.push(new THREE.Vector3(rx, groundHeightAt(rx, rz) + 0.85, rz));
  }
  const rimLineGeo = new THREE.BufferGeometry().setFromPoints(rimPoints);
  const rimLineMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.65,
  });
  const rimLine = new THREE.Line(rimLineGeo, rimLineMat);
  rimLine.name = 'campSafezoneRim';
  group.add(rimLine);

  const update = (
    elapsed: number,
    delta: number,
    playerPos: THREE.Vector3,
    tod: TimeOfDay,
  ) => {
    safezoneUniforms.uTime.value = elapsed;
    groundRingMat.opacity = 0.82 + Math.sin(elapsed * 2.4) * 0.12;
    // Flicker campfire & lantern warmth
    const flicker = 0.88 + Math.sin(elapsed * 11.5) * 0.08 + Math.cos(elapsed * 17.3) * 0.06;
    flameOuter.scale.set(0.95 + Math.sin(elapsed * 9) * 0.08, flicker * 1.06, 0.95);
    flameInner.scale.set(1, 0.85 + Math.cos(elapsed * 13) * 0.14, 1);

    const isLowLight = tod === 'dawn' || tod === 'dusk';
    if (lanternLight) {
      lanternLight.intensity = (isLowLight ? 4.8 : 1.8) * (0.96 + Math.sin(elapsed * 5.2) * 0.04);
    }
    if (fireLight) {
      fireLight.intensity = (isLowLight ? 4.2 : 2.1) * flicker;
    }

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      const dist = npc.pos.distanceTo(playerPos);
      if (npc.flinchTimer > 0) npc.flinchTimer = Math.max(0, npc.flinchTimer - delta);

      // Update Hank's gentle patrol when player isn't right beside him
      let isWalking = false;
      if (npc.patrolFrom && npc.patrolTo) {
        if (dist < 3.6) {
          npc.patrolPause = 1.6;
        } else if (npc.patrolPause > 0) {
          npc.patrolPause -= delta;
        } else {
          isWalking = true;
          const speed = 0.22; // slow calm stroll (~1.1 m/s over ~5.1m path)
          npc.patrolT += npc.patrolDir * speed * delta;
          if (npc.patrolT >= 1) {
            npc.patrolT = 1;
            npc.patrolDir = -1;
            npc.patrolPause = 3.2;
          } else if (npc.patrolT <= 0) {
            npc.patrolT = 0;
            npc.patrolDir = 1;
            npc.patrolPause = 3.2;
          }
          npc.pos.lerpVectors(npc.patrolFrom, npc.patrolTo, npc.patrolT);
          npc.pos.y = groundHeightAt(npc.pos.x, npc.pos.z);
          npc.interactPos.copy(npc.pos);
          npc.root.position.copy(npc.pos);
        }
      }

      // Face player politely when player approaches, else look along baseYaw / patrol heading
      let desiredYaw = npc.baseYaw;
      if (dist < 7.5 && npc.id !== 'boone') {
        desiredYaw = Math.atan2(playerPos.x - npc.pos.x, playerPos.z - npc.pos.z);
      } else if (npc.patrolFrom && npc.patrolTo && isWalking) {
        const dx = (npc.patrolTo.x - npc.patrolFrom.x) * npc.patrolDir;
        const dz = (npc.patrolTo.z - npc.patrolFrom.z) * npc.patrolDir;
        desiredYaw = Math.atan2(dx, dz);
      }

      let diff = desiredYaw - npc.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.currentYaw += diff * Math.min(1, delta * 4.5);
      npc.root.rotation.y = npc.currentYaw;

      // Subtle head turn toward player (especially Boone over the counter)
      if (dist < 9.0) {
        const lookYaw = Math.atan2(playerPos.x - npc.pos.x, playerPos.z - npc.pos.z) - npc.currentYaw;
        let rel = lookYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        npc.headGroup.rotation.y = THREE.MathUtils.damp(
          npc.headGroup.rotation.y,
          THREE.MathUtils.clamp(rel, -0.75, 0.75),
          6,
          delta,
        );
      } else {
        npc.headGroup.rotation.y = THREE.MathUtils.damp(npc.headGroup.rotation.y, 0, 4, delta);
      }

      // Walking or idle animation
      if (isWalking) {
        const swing = Math.sin(elapsed * 5.2) * 0.42;
        npc.leftLeg.rotation.x = swing;
        npc.rightLeg.rotation.x = -swing;
        npc.leftArm.rotation.x = -swing * 0.65;
        npc.rightArm.rotation.x = swing * 0.45;
      } else {
        npc.leftLeg.rotation.x = THREE.MathUtils.damp(npc.leftLeg.rotation.x, 0, 8, delta);
        npc.rightLeg.rotation.x = THREE.MathUtils.damp(npc.rightLeg.rotation.x, 0, 8, delta);
        npc.leftArm.rotation.x = THREE.MathUtils.damp(
          npc.leftArm.rotation.x,
          Math.sin(elapsed * 1.4 + i) * 0.04,
          6,
          delta,
        );

        // Maeve periodically raises her binoculars
        if (npc.id === 'maeve') {
          const raiseBino = dist > 4.5 && Math.sin(elapsed * 0.55) > 0.35;
          const targetArmX = raiseBino ? -1.15 : Math.sin(elapsed * 1.3) * 0.05;
          npc.rightArm.rotation.x = THREE.MathUtils.damp(npc.rightArm.rotation.x, targetArmX, 4.5, delta);
        } else {
          npc.rightArm.rotation.x = THREE.MathUtils.damp(
            npc.rightArm.rotation.x,
            Math.cos(elapsed * 1.5 + i) * 0.04,
            6,
            delta,
          );
        }
      }

      // Flinch slightly if player shoots very close to camp
      const crouchDuck = npc.flinchTimer > 0 ? 0.16 : 0;
      npc.torsoPivot.rotation.x = THREE.MathUtils.damp(
        npc.torsoPivot.rotation.x,
        crouchDuck + Math.sin(elapsed * 1.7 + i) * 0.02,
        10,
        delta,
      );

      // Fade nameplate sprite smoothly by distance
      const targetOpacity =
        dist < 12 ? 0.92 : dist < 19 ? 0.92 * (1 - (dist - 12) / 7) : 0;
      const mat = npc.labelSprite.material as THREE.SpriteMaterial;
      mat.opacity = targetOpacity;
      npc.labelSprite.visible = targetOpacity > 0.03;
    }
  };

  const reactNearShot = (playerPos: THREE.Vector3) => {
    for (const npc of npcs) {
      if (npc.pos.distanceTo(playerPos) < 16) {
        npc.flinchTimer = 0.65;
      }
    }
  };

  return {
    group,
    colliders,
    raycastBlockers,
    shopPos,
    npcs,
    update,
    reactNearShot,
  };
}

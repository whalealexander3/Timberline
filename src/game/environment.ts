import * as THREE from 'three';
import { BridgesHandle, buildRiverBridges } from './bridges';
import {
  applyWindSway,
  createBarkTexture,
  createBirchTrunkGeo,
  createBoughTierGeo,
  createConiferTrunkGeo,
  createGrassClumpGeo,
  createLeafClusterTexture,
  createLeafCrownGeo,
  createPineBoughTexture,
} from './foliage';
import { OutpostHandle, buildOutpost } from './outpost';
import {
  PLAYER_OVERLOOK,
  WATER_LEVEL,
  WORLD_RADIUS,
  creekCenterXAt,
  groundHeightAt,
  groundSlopeAt,
  isInCampSafezone,
  isRiverFrozen,
} from './terrain';
import { MapId, TimeOfDay } from './types';
import { MAP_CONFIGS } from './worldCatalog';

export interface ObstacleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface EnvironmentHandle {
  applyTimeOfDay: (tod: TimeOfDay) => void;
  setOutdoorVisible: (visible: boolean) => void;
  update: (elapsed: number, delta: number) => void;
  dispose: () => void;
  colliders: ObstacleCollider[];
  raycastBlockers: THREE.Object3D[];
  bridges: BridgesHandle;
  outpost: OutpostHandle;
}

function createSkyDome(initialTop: number, initialHorizon: number, initialSun: number): {
  mesh: THREE.Mesh;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
  };
} {
  const uniforms = {
    uTopColor: { value: new THREE.Color(initialTop) },
    uHorizonColor: { value: new THREE.Color(initialHorizon) },
    uSunDir: { value: new THREE.Vector3(0.6, 0.3, -0.5).normalize() },
    uSunColor: { value: new THREE.Color(initialSun) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.52));
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * 0.38;
        col += uSunColor * smoothstep(0.996, 0.9994, sunAmt) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(680, 32, 20), mat);
  mesh.name = 'skyDome';
  return { mesh, uniforms };
}

function createHawkGroup(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f28,
    roughness: 0.78,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x4d3d33,
    roughness: 0.82,
  });

  const body = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.85, 6),
    bodyMat,
  );
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const leftWingPivot = new THREE.Group();
  const leftWing = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.04, 0.34),
    wingMat,
  );
  leftWing.position.set(-0.58, 0, -0.04);
  leftWing.rotation.y = 0.14;
  leftWingPivot.add(leftWing);
  group.add(leftWingPivot);

  const rightWingPivot = new THREE.Group();
  const rightWing = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.04, 0.34),
    wingMat,
  );
  rightWing.position.set(0.58, 0, -0.04);
  rightWing.rotation.y = -0.14;
  rightWingPivot.add(rightWing);
  group.add(rightWingPivot);

  group.userData.leftWing = leftWingPivot;
  group.userData.rightWing = rightWingPivot;
  return group;
}

export function buildEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  initialTod: TimeOfDay,
  mapId: MapId = 'timberline',
): EnvironmentHandle {
  const cfg = MAP_CONFIGS[mapId];
  const presets = cfg.timePresets;
  const colliders: ObstacleCollider[] = [];
  const raycastBlockers: THREE.Object3D[] = [];
  const outdoorGroup = new THREE.Group();
  outdoorGroup.name = `env_${mapId}`;
  scene.add(outdoorGroup);

  // Sky Dome
  const sky = createSkyDome(
    presets[initialTod].skyTop,
    presets[initialTod].skyHorizon,
    presets[initialTod].sunColor,
  );
  outdoorGroup.add(sky.mesh);

  // Lights
  const hemi = new THREE.HemisphereLight(
    presets[initialTod].hemiSky,
    presets[initialTod].hemiGround,
    presets[initialTod].hemiIntensity,
  );
  outdoorGroup.add(hemi);

  const keyLight = new THREE.DirectionalLight(
    presets[initialTod].sunColor,
    presets[initialTod].sunIntensity,
  );
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(2048, 2048);
  const d = 88;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 280;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.025;
  outdoorGroup.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x9fc2e6, 0.45);
  rimLight.position.set(-60, 40, 80);
  outdoorGroup.add(rimLight);

  const fog = new THREE.FogExp2(presets[initialTod].fogColor, presets[initialTod].fogDensity);
  scene.fog = fog;
  scene.background = new THREE.Color(presets[initialTod].fogColor);

  // Creek water plane (solid cracked glacial ice on Frostpeak Tundra)
  const isFrozenRiver = isRiverFrozen(mapId);
  const waterGeo = new THREE.PlaneGeometry(WORLD_RADIUS * 2.1, WORLD_RADIUS * 2.1, 48, 48);
  waterGeo.rotateX(-Math.PI / 2);

  let waterMat: THREE.MeshStandardMaterial;
  if (isFrozenRiver) {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cctx = colorCanvas.getContext('2d')!;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rctx = roughCanvas.getContext('2d')!;

    // Deep glacial blue-white base
    const grad = cctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#9cc4dc');
    grad.addColorStop(0.5, '#b8d9ec');
    grad.addColorStop(1, '#92bdd7');
    cctx.fillStyle = grad;
    cctx.fillRect(0, 0, size, size);

    // Glossy ice base roughness (darker = shinier glare ice)
    rctx.fillStyle = '#2d2d2d';
    rctx.fillRect(0, 0, size, size);

    // Deterministic seeded PRNG for consistent ice patterns
    let iseed = 73319;
    const irand = () => {
      iseed = (iseed * 1664525 + 1013904223) % 4294967296;
      return iseed / 4294967296;
    };

    // Subtle deep-blue subsurface ice shelves
    for (let i = 0; i < 42; i++) {
      const x = irand() * size;
      const y = irand() * size;
      const r = 28 + irand() * 78;
      const g = cctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(72, 126, 162, 0.28)');
      g.addColorStop(1, 'rgba(72, 126, 162, 0)');
      cctx.fillStyle = g;
      cctx.beginPath();
      cctx.arc(x, y, r, 0, Math.PI * 2);
      cctx.fill();
    }

    // Wind-swept frost & snow-dusted patches (matte on roughness map)
    for (let i = 0; i < 64; i++) {
      const x = irand() * size;
      const y = irand() * size;
      const rx = 24 + irand() * 70;
      const ry = 8 + irand() * 24;
      const rot = -0.35 + (irand() - 0.5) * 0.4;
      const alpha = 0.14 + irand() * 0.26;
      cctx.save();
      cctx.translate(x, y);
      cctx.rotate(rot);
      cctx.fillStyle = `rgba(235, 245, 252, ${alpha.toFixed(3)})`;
      cctx.beginPath();
      cctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      cctx.fill();
      cctx.restore();

      rctx.save();
      rctx.translate(x, y);
      rctx.rotate(rot);
      rctx.fillStyle = `rgba(195, 195, 195, ${(alpha * 1.45).toFixed(3)})`;
      rctx.beginPath();
      rctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      rctx.fill();
      rctx.restore();
    }

    // Crisp crystalline fracture lines / pressure cracks
    for (let c = 0; c < 26; c++) {
      let cx = irand() * size;
      let cy = irand() * size;
      let ang = irand() * Math.PI * 2;
      const steps = 4 + Math.floor(irand() * 6);
      const bright = 0.48 + irand() * 0.42;

      cctx.strokeStyle = `rgba(244, 250, 255, ${bright.toFixed(2)})`;
      cctx.lineWidth = 0.8 + irand() * 1.5;
      cctx.beginPath();
      cctx.moveTo(cx, cy);

      rctx.strokeStyle = 'rgba(215, 215, 215, 0.8)';
      rctx.lineWidth = cctx.lineWidth + 0.8;
      rctx.beginPath();
      rctx.moveTo(cx, cy);

      for (let s = 0; s < steps; s++) {
        ang += (irand() - 0.5) * 1.15;
        const len = 14 + irand() * 34;
        cx += Math.cos(ang) * len;
        cy += Math.sin(ang) * len;
        cctx.lineTo(cx, cy);
        rctx.lineTo(cx, cy);

        // Occasional hairline branch crack
        if (irand() > 0.55) {
          const bang = ang + (irand() > 0.5 ? 0.65 : -0.65) + (irand() - 0.5) * 0.3;
          const blen = 10 + irand() * 20;
          cctx.moveTo(cx, cy);
          cctx.lineTo(cx + Math.cos(bang) * blen, cy + Math.sin(bang) * blen);
          cctx.moveTo(cx, cy);
          rctx.moveTo(cx, cy);
          rctx.lineTo(cx + Math.cos(bang) * blen, cy + Math.sin(bang) * blen);
        }
      }
      cctx.stroke();
      rctx.stroke();
    }

    const iceColorTex = new THREE.CanvasTexture(colorCanvas);
    iceColorTex.wrapS = THREE.RepeatWrapping;
    iceColorTex.wrapT = THREE.RepeatWrapping;
    iceColorTex.repeat.set(24, 24);
    iceColorTex.colorSpace = THREE.SRGBColorSpace;
    iceColorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const iceRoughTex = new THREE.CanvasTexture(roughCanvas);
    iceRoughTex.wrapS = THREE.RepeatWrapping;
    iceRoughTex.wrapT = THREE.RepeatWrapping;
    iceRoughTex.repeat.set(24, 24);
    iceRoughTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    waterMat = new THREE.MeshStandardMaterial({
      color: 0xeaf5fc,
      map: iceColorTex,
      roughnessMap: iceRoughTex,
      roughness: 0.72,
      metalness: 0.14,
      transparent: false,
      envMapIntensity: 1.0,
    });
  } else {
    waterMat = new THREE.MeshStandardMaterial({
      color: cfg.waterColor,
      roughness: 0.14,
      metalness: 0.65,
      transparent: true,
      opacity: cfg.waterOpacity,
    });
  }

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;
  waterMesh.name = isFrozenRiver ? 'frozen_river' : 'water';
  outdoorGroup.add(waterMesh);

  // Deterministic pseudo-random generator seeded slightly differently per map
  let seed =
    mapId === 'frostpeak'
      ? 246813
      : mapId === 'redrock'
        ? 918273
        : mapId === 'golden_basin'
          ? 551199
          : 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const windUniforms = { uTime: { value: 0 } };

  // --- Instanced Realistic Multi-Whorl Conifers (Pine / Snow Spruce / Juniper / Autumn Pine) ---
  const pineCount = Math.round(cfg.pineCount * 1.45);
  const isJuniper = cfg.pineStyle === 'juniper';
  const isSnowSpruce = cfg.pineStyle === 'snow_spruce';

  const pineBarkTex = createBarkTexture(isJuniper ? 'juniper' : 'pine', maxAniso);
  const pineBoughTex = createPineBoughTexture(cfg.pineStyle, maxAniso);

  const trunkGeo = createConiferTrunkGeo(isJuniper);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: isJuniper ? 0xd8cec2 : 0xefe2d4,
    map: pineBarkTex,
    roughness: 0.94,
    metalness: 0.01,
  });

  const tier1Geo = isJuniper
    ? createBoughTierGeo([
        { y: 1.55, count: 6, length: 2.35, width: 1.65, pitch: 0.08, droop: 0.22, yawOffset: 0.0, aoInner: 0.54, aoOuter: 1.02, addSideFin: true },
        { y: 2.15, count: 5, length: 2.05, width: 1.55, pitch: 0.14, droop: 0.18, yawOffset: 0.55, aoInner: 0.6, aoOuter: 1.06, addSideFin: false },
      ])
    : createBoughTierGeo(
        [
          { y: 3.45, count: 8, length: 3.35, width: 2.15, pitch: -0.58, droop: 0.55, yawOffset: 0.0, aoInner: 0.38, aoOuter: 0.94, addSideFin: true },
          { y: 4.55, count: 8, length: 3.05, width: 1.98, pitch: -0.54, droop: 0.48, yawOffset: 0.42, aoInner: 0.42, aoOuter: 0.98, addSideFin: true },
          { y: 5.65, count: 7, length: 2.75, width: 1.82, pitch: -0.5, droop: 0.42, yawOffset: 0.88, aoInner: 0.48, aoOuter: 1.02, addSideFin: true },
        ],
        false,
        10.6,
        2.6,
        true,
        3.2,
        6.4,
        2.45,
      );

  const tier2Geo = isJuniper
    ? createBoughTierGeo([
        { y: 2.65, count: 6, length: 1.75, width: 1.35, pitch: 0.18, droop: 0.15, yawOffset: 0.28, aoInner: 0.66, aoOuter: 1.1 },
      ])
    : createBoughTierGeo([
        { y: 6.75, count: 7, length: 2.42, width: 1.65, pitch: -0.46, droop: 0.36, yawOffset: 0.24, aoInner: 0.54, aoOuter: 1.06, addSideFin: true },
        { y: 7.75, count: 6, length: 2.08, width: 1.48, pitch: -0.4, droop: 0.3, yawOffset: 0.72, aoInner: 0.6, aoOuter: 1.1, addSideFin: true },
        { y: 8.75, count: 6, length: 1.72, width: 1.28, pitch: -0.34, droop: 0.24, yawOffset: 1.12, aoInner: 0.66, aoOuter: 1.12, addSideFin: true },
      ]);

  const tier3Geo = isJuniper
    ? createBoughTierGeo(
        [
          { y: 3.15, count: 5, length: 1.25, width: 1.05, pitch: 0.28, droop: 0.08, yawOffset: 0.9, aoInner: 0.74, aoOuter: 1.15 },
        ],
        false,
      )
    : createBoughTierGeo(
        [
          { y: 9.65, count: 6, length: 1.38, width: 1.08, pitch: -0.26, droop: 0.18, yawOffset: 0.36, aoInner: 0.72, aoOuter: 1.15, addSideFin: true },
          { y: 10.45, count: 5, length: 1.02, width: 0.85, pitch: -0.14, droop: 0.12, yawOffset: 0.86, aoInner: 0.78, aoOuter: 1.18, addSideFin: false },
          { y: 11.15, count: 4, length: 0.68, width: 0.64, pitch: 0.06, droop: 0.06, yawOffset: 1.35, aoInner: 0.82, aoOuter: 1.2, addSideFin: false },
        ],
        true,
        10.9,
        2.5,
      );

  const pineNeedleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pineBoughTex,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: isSnowSpruce ? 0.78 : 0.88,
    metalness: 0.0,
  });
  applyWindSway(pineNeedleMat, windUniforms, 0.075, 1.28, 2.8);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
  const tier1Inst = new THREE.InstancedMesh(tier1Geo, pineNeedleMat, pineCount);
  const tier2Inst = new THREE.InstancedMesh(tier2Geo, pineNeedleMat, pineCount);
  const tier3Inst = new THREE.InstancedMesh(tier3Geo, pineNeedleMat, pineCount);

  trunkInst.castShadow = !isSoftwareGl;
  tier1Inst.castShadow = !isSoftwareGl;
  tier2Inst.castShadow = !isSoftwareGl;
  tier3Inst.castShadow = !isSoftwareGl;
  trunkInst.receiveShadow = true;
  tier1Inst.receiveShadow = true;
  tier2Inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const snowTint = new THREE.Color(0xddeaf4);
  let placedPines = 0;
  let attempts = 0;

  while (placedPines < pineCount && attempts < 4800) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 16 + Math.pow(rand(), 0.72) * (WORLD_RADIUS - 22);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    if (isInCampSafezone(x, z, 2.6)) continue;
    if (Math.hypot(x - PLAYER_OVERLOOK.x, z - PLAYER_OVERLOOK.z) < 15.5) continue;
    const nearBridge =
      Math.abs(x - creekCenterXAt(z)) < 18 &&
      (Math.abs(z + 58) < 4.5 || Math.abs(z - 4) < 4.5 || Math.abs(z - 62) < 4.5);
    if (nearBridge) continue;

    const y = groundHeightAt(x, z, mapId);
    if (y < WATER_LEVEL + 0.55 || y > 24) continue;
    if (groundSlopeAt(x, z, mapId) > 0.32) continue;

    const s = isJuniper ? 0.8 + rand() * 0.65 : 0.82 + rand() * 0.52;
    dummy.position.set(x, y - 0.16, z);
    dummy.rotation.set(
      (rand() - 0.5) * 0.05,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.05,
    );
    dummy.scale.set(s, s * (0.9 + rand() * 0.25), s);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(placedPines, dummy.matrix);
    tier1Inst.setMatrixAt(placedPines, dummy.matrix);
    tier2Inst.setMatrixAt(placedPines, dummy.matrix);
    tier3Inst.setMatrixAt(placedPines, dummy.matrix);

    const gShift = rand();
    tint.setRGB(
      cfg.pineRgbBase[0] + gShift * cfg.pineRgbSpread[0],
      cfg.pineRgbBase[1] + gShift * cfg.pineRgbSpread[1],
      cfg.pineRgbBase[2] + gShift * cfg.pineRgbSpread[2],
    );
    // Keep natural rich alpine evergreen tone (neither muddy nor neon)
    tint.multiplyScalar(1.22);
    tier1Inst.setColorAt(placedPines, tint);
    if (isSnowSpruce) {
      tier2Inst.setColorAt(placedPines, tint.clone().lerp(snowTint, 0.38));
      tier3Inst.setColorAt(placedPines, tint.clone().lerp(snowTint, 0.68));
    } else {
      tier2Inst.setColorAt(placedPines, tint.clone().multiplyScalar(1.06));
      tier3Inst.setColorAt(placedPines, tint.clone().multiplyScalar(1.14));
    }

    if (radius < 215) {
      colliders.push({ x, z, radius: 0.52 * s });
    }
    placedPines++;
  }

  trunkInst.count = placedPines;
  tier1Inst.count = placedPines;
  tier2Inst.count = placedPines;
  tier3Inst.count = placedPines;
  [trunkInst, tier1Inst, tier2Inst, tier3Inst].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    outdoorGroup.add(m);
  });
  trunkInst.userData.surfaceKind = 'wood';
  raycastBlockers.push(trunkInst);

  // --- Instanced Realistic Deciduous Trees (Aspens / Birches / Maples / Cottonwoods) ---
  const aspenCount = Math.round(cfg.aspenCount * 1.4);
  const birchBarkTex = createBarkTexture('birch', maxAniso);
  const leafClusterTex = createLeafClusterTexture(mapId, maxAniso);

  const aspenTrunkGeo = createBirchTrunkGeo();
  const aspenTrunkMat = new THREE.MeshStandardMaterial({
    color: mapId === 'timberline' || mapId === 'frostpeak' ? 0xf3efe8 : cfg.aspenTrunk,
    map: birchBarkTex,
    roughness: 0.88,
  });
  const aspenCrownGeo = createLeafCrownGeo();
  const aspenCrownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafClusterTex,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.82,
  });
  applyWindSway(aspenCrownMat, windUniforms, 0.115, 1.65, 3.8);

  const aspenTrunkInst = new THREE.InstancedMesh(
    aspenTrunkGeo,
    aspenTrunkMat,
    aspenCount,
  );
  const aspenCrownInst = new THREE.InstancedMesh(
    aspenCrownGeo,
    aspenCrownMat,
    aspenCount,
  );
  aspenTrunkInst.castShadow = !isSoftwareGl;
  aspenCrownInst.castShadow = !isSoftwareGl;
  aspenTrunkInst.receiveShadow = true;
  aspenCrownInst.receiveShadow = true;

  let placedAspens = 0;
  attempts = 0;
  while (placedAspens < aspenCount && attempts < 2200) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 18 + rand() * 175;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (isInCampSafezone(x, z, 2.6)) continue;
    if (Math.hypot(x - PLAYER_OVERLOOK.x, z - PLAYER_OVERLOOK.z) < 15.5) continue;
    const y = groundHeightAt(x, z, mapId);
    if (y < WATER_LEVEL + 0.4 || y > 12) continue;

    const s = 0.8 + rand() * 0.48;
    dummy.position.set(x, y - 0.12, z);
    dummy.rotation.set((rand() - 0.5) * 0.05, rand() * Math.PI * 2, (rand() - 0.5) * 0.05);
    dummy.scale.set(s, s * (0.94 + rand() * 0.2), s);
    dummy.updateMatrix();
    aspenTrunkInst.setMatrixAt(placedAspens, dummy.matrix);
    aspenCrownInst.setMatrixAt(placedAspens, dummy.matrix);

    const warm = rand();
    tint.setRGB(
      cfg.aspenRgbBase[0] + warm * cfg.aspenRgbSpread[0],
      cfg.aspenRgbBase[1] + warm * cfg.aspenRgbSpread[1],
      cfg.aspenRgbBase[2] + warm * cfg.aspenRgbSpread[2],
    );
    tint.multiplyScalar(1.26);
    aspenCrownInst.setColorAt(placedAspens, tint);
    colliders.push({ x, z, radius: 0.42 * s });
    placedAspens++;
  }
  aspenTrunkInst.count = placedAspens;
  aspenCrownInst.count = placedAspens;
  [aspenTrunkInst, aspenCrownInst].forEach((m) => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    outdoorGroup.add(m);
  });
  aspenTrunkInst.userData.surfaceKind = 'wood';
  raycastBlockers.push(aspenTrunkInst);

  // --- Instanced Boulders (Granite / Ice Slate / Red Sandstone) ---
  const rockCount = Math.round((mapId === 'redrock' ? 120 : 95) * 1.45);
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 1);
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 0.84 + 0.28 * Math.sin(vx * 3.1 + vy * 2.4 + vz * 1.9);
    rPos.setXYZ(i, vx * n, vy * n * (mapId === 'redrock' ? 0.68 : 0.76), vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = true;

  let placedRocks = 0;
  attempts = 0;
  while (placedRocks < rockCount && attempts < 1800) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 14 + rand() * 195;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (isInCampSafezone(x, z, 2.2)) continue;
    if (Math.hypot(x - PLAYER_OVERLOOK.x, z - PLAYER_OVERLOOK.z) < 15.5) continue;
    if (
      Math.abs(x - creekCenterXAt(z)) < 18 &&
      (Math.abs(z + 58) < 4.5 || Math.abs(z - 4) < 4.5 || Math.abs(z - 62) < 4.5)
    ) {
      continue;
    }

    const y = groundHeightAt(x, z, mapId);
    const s = (mapId === 'redrock' ? 0.85 : 0.65) + rand() * 1.75;
    dummy.position.set(x, y + s * 0.22, z);
    dummy.rotation.set(rand() * 0.4, rand() * Math.PI * 2, rand() * 0.4);
    dummy.scale.set(
      s * (0.9 + rand() * 0.45),
      s * (mapId === 'redrock' ? 0.95 : 0.75),
      s * (0.9 + rand() * 0.45),
    );
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);

    const shade = 0.8 + rand() * 0.38;
    tint.setRGB(
      cfg.rockColor[0] * shade,
      cfg.rockColor[1] * shade,
      cfg.rockColor[2] * shade,
    );
    rockInst.setColorAt(placedRocks, tint);
    colliders.push({ x, z, radius: s * 0.92 });
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  outdoorGroup.add(rockInst);
  rockInst.userData.surfaceKind = 'stone';
  raycastBlockers.push(rockInst);

  // --- Instanced Lush Curved Multi-Blade Grass Clumps ---
  const grassCount = Math.round((mapId === 'frostpeak' ? 560 : 1200) * 1.6);
  const grassGeo = createGrassClumpGeo();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.0,
  });
  applyWindSway(grassMat, windUniforms, 0.11, 2.35, 0.02);

  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  grassInst.receiveShadow = true;
  let placedGrass = 0;
  attempts = 0;
  while (placedGrass < grassCount && attempts < 5400) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 5 + rand() * 190;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    // Keep grass clear of Outfitter shop deck & campfire pit
    if (Math.hypot(x - 22.0, z - 8.2) < 4.2) continue;
    if (Math.hypot(x - 27.4, z - 11.4) < 1.8) continue;
    const y = groundHeightAt(x, z, mapId);
    if (y < WATER_LEVEL + 0.22 || y > 15) continue;
    const s = 0.78 + rand() * 0.88;
    dummy.position.set(x, y - 0.04, z);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    dummy.scale.set(s * (0.95 + rand() * 0.35), s * (0.72 + rand() * 0.65), s * (0.95 + rand() * 0.35));
    dummy.updateMatrix();
    grassInst.setMatrixAt(placedGrass, dummy.matrix);
    const v = rand();
    tint.setRGB(
      cfg.grassRgbBase[0] + v * cfg.grassRgbSpread[0],
      cfg.grassRgbBase[1] + v * cfg.grassRgbSpread[1],
      cfg.grassRgbBase[2] + v * cfg.grassRgbSpread[2],
    );
    tint.multiplyScalar(1.24);
    grassInst.setColorAt(placedGrass, tint);
    placedGrass++;
  }
  grassInst.count = placedGrass;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  outdoorGroup.add(grassInst);

  // --- Soaring Hawks ---
  const hawks: { group: THREE.Group; radius: number; speed: number; height: number; phase: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const hGroup = createHawkGroup();
    outdoorGroup.add(hGroup);
    hawks.push({
      group: hGroup,
      radius: 38 + i * 18,
      speed: 0.12 + i * 0.025,
      height: 30 + i * 6,
      phase: i * 1.7,
    });
  }

  // --- Atmospheric Dust / Snow / Pollen / Autumn Leaf Motes ---
  const particleCount = mapId === 'frostpeak' ? 420 : 180;
  const pPos = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    pPos[i * 3] = (rand() - 0.5) * 160;
    pPos[i * 3 + 1] = 1 + rand() * 18;
    pPos[i * 3 + 2] = (rand() - 0.5) * 160;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: cfg.particleColor,
    size: cfg.particleSize,
    transparent: true,
    opacity: cfg.particleOpacity,
    depthWrite: false,
  });
  const particles = new THREE.Points(pGeo, pMat);
  outdoorGroup.add(particles);

  let currentTod = initialTod;
  const applyTimeOfDay = (tod: TimeOfDay) => {
    currentTod = tod;
    const p = presets[tod];
    sky.uniforms.uTopColor.value.setHex(p.skyTop);
    sky.uniforms.uHorizonColor.value.setHex(p.skyHorizon);
    sky.uniforms.uSunDir.value.set(...p.sunPos).normalize();
    sky.uniforms.uSunColor.value.setHex(p.sunColor);

    keyLight.color.setHex(p.sunColor);
    keyLight.intensity = p.sunIntensity;
    keyLight.position.set(...p.sunPos);

    hemi.color.setHex(p.hemiSky);
    hemi.groundColor.setHex(p.hemiGround);
    hemi.intensity = p.hemiIntensity;

    if (outdoorGroup.visible) {
      fog.color.setHex(p.fogColor);
      fog.density = p.fogDensity;
      (scene.background as THREE.Color).setHex(p.fogColor);
      renderer.toneMappingExposure = p.exposure;
    }
  };

  const setOutdoorVisible = (visible: boolean) => {
    outdoorGroup.visible = visible;
    if (visible) {
      applyTimeOfDay(currentTod);
    } else {
      fog.color.setHex(0x1b140f);
      fog.density = 0.004;
      (scene.background as THREE.Color).setHex(0x16100c);
      renderer.toneMappingExposure = 1.1;
    }
  };

  applyTimeOfDay(initialTod);

  const isSnowing = mapId === 'frostpeak';
  const update = (elapsed: number, delta: number) => {
    if (!outdoorGroup.visible) return;
    windUniforms.uTime.value = elapsed;
    if (!isFrozenRiver) {
      waterMesh.position.y = WATER_LEVEL + Math.sin(elapsed * 1.4) * 0.025;
    } else {
      waterMesh.position.y = WATER_LEVEL;
    }

    for (let i = 0; i < hawks.length; i++) {
      const h = hawks[i];
      const ang = elapsed * h.speed + h.phase;
      const nx = Math.cos(ang) * h.radius;
      const nz = Math.sin(ang) * h.radius;
      h.group.position.set(nx, h.height + Math.sin(elapsed * 0.6 + h.phase) * 1.5, nz);
      h.group.rotation.y = -ang;
      h.group.rotation.z = 0.16;

      const flap = Math.sin(elapsed * 4.5 + h.phase) * 0.25;
      const lw = h.group.userData.leftWing as THREE.Group;
      const rw = h.group.userData.rightWing as THREE.Group;
      lw.rotation.z = flap;
      rw.rotation.z = -flap;
    }

    particles.rotation.y += delta * (isSnowing ? 0.022 : 0.012);
    if (isSnowing) {
      const attr = pGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        let y = attr.getY(i) - delta * 2.2;
        if (y < 0.2) y = 18;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  };

  // --- Timber River Bridges ---
  const bridges = buildRiverBridges(isSoftwareGl);
  outdoorGroup.add(bridges.group);
  raycastBlockers.push(...bridges.raycastBlockers);
  colliders.push(...bridges.colliders);

  // --- Spawn Outfitter Hunting Shop & Camp NPCs ---
  const outpost = buildOutpost(isSoftwareGl);
  outdoorGroup.add(outpost.group);
  raycastBlockers.push(...outpost.raycastBlockers);
  colliders.push(...outpost.colliders);

  const dispose = () => {
    scene.remove(outdoorGroup);
    outdoorGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) {
        (obj as THREE.Mesh).geometry.dispose();
      }
      const mat = (obj as THREE.Mesh).material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    });
  };

  return {
    applyTimeOfDay,
    setOutdoorVisible,
    update,
    dispose,
    colliders,
    raycastBlockers,
    bridges,
    outpost,
  };
}

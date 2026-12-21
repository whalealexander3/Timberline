import * as THREE from 'three';
import { ObstacleCollider } from './environment';
import { WATER_LEVEL, creekCenterXAt, groundHeightAt } from './terrain';

export interface BridgeSpec {
  centerX: number;
  centerZ: number;
  yaw: number;
  cosYaw: number;
  sinYaw: number;
  halfSpan: number;
  halfWidth: number;
  deckBaseY: number;
  archLift: number;
  westGroundY: number;
  eastGroundY: number;
}

export interface BridgesHandle {
  group: THREE.Group;
  raycastBlockers: THREE.Object3D[];
  colliders: ObstacleCollider[];
  getDeckHeightAt: (x: number, z: number) => number | null;
  constrainToBridgeSides: (pos: THREE.Vector3) => void;
}

function createTimberPlankTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6c4d34';
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 60; i++) {
    const y = (i / 60) * 128;
    ctx.strokeStyle =
      i % 4 === 0 ? 'rgba(36, 22, 12, 0.35)' : 'rgba(130, 96, 62, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + Math.sin(i * 0.4) * 1.5);
    ctx.bezierCurveTo(85, y - 2, 170, y + 2, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function evalBridgeHeightLocal(
  spec: BridgeSpec,
  lx: number,
): number {
  const absX = Math.abs(lx);
  const rampStart = spec.halfSpan - 3.6;
  const centerCrown = spec.deckBaseY + spec.archLift;

  if (absX <= rampStart) {
    const t = absX / Math.max(0.01, rampStart);
    // Smooth gentle camber in the central span
    return spec.deckBaseY + (1 - t * t) * spec.archLift;
  }

  // Approach ramp smoothly matching bank ground height
  const bankY = lx < 0 ? spec.westGroundY : spec.eastGroundY;
  const rampT = THREE.MathUtils.clamp(
    (absX - rampStart) / (spec.halfSpan - rampStart),
    0,
    1,
  );
  const smoothRamp = rampT * rampT * (3 - 2 * rampT);
  return THREE.MathUtils.lerp(spec.deckBaseY, bankY - 0.04, smoothRamp);
}

export function buildRiverBridges(isSoftwareGl: boolean): BridgesHandle {
  const group = new THREE.Group();
  group.name = 'riverBridges';
  const raycastBlockers: THREE.Object3D[] = [];
  const colliders: ObstacleCollider[] = [];
  const specs: BridgeSpec[] = [];

  const plankTex = createTimberPlankTexture();
  const deckMat = new THREE.MeshStandardMaterial({
    map: plankTex,
    color: 0x8f6b49,
    roughness: 0.88,
    metalness: 0.03,
  });
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x4b3320,
    roughness: 0.92,
    metalness: 0.02,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x26292c,
    roughness: 0.45,
    metalness: 0.78,
  });

  // Three scenic timber bridges spanning North, Central Meadow, and South creek bends
  const bridgeZCoords = [-58, 4, 62];
  const halfWidth = 1.65;

  for (const bz of bridgeZCoords) {
    const cx = creekCenterXAt(bz);
    // Tangent along creek centerline to orient bridge perpendicular to water flow
    const dxDz = (creekCenterXAt(bz + 2.5) - creekCenterXAt(bz - 2.5)) / 5;
    const yaw = -Math.atan(dxDz);
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);

    // Measure water width around this bend so bridge spans dry bank-to-bank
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
    const westX = cx - halfSpan * cosYaw;
    const westZ = bz + halfSpan * sinYaw;
    const eastX = cx + halfSpan * cosYaw;
    const eastZ = bz - halfSpan * sinYaw;

    const westGroundY = groundHeightAt(westX, westZ);
    const eastGroundY = groundHeightAt(eastX, eastZ);
    const deckBaseY = Math.max(
      WATER_LEVEL + 0.78,
      Math.max(westGroundY, eastGroundY) + 0.16,
    );
    const archLift = 0.48;

    const spec: BridgeSpec = {
      centerX: cx,
      centerZ: bz,
      yaw,
      cosYaw,
      sinYaw,
      halfSpan,
      halfWidth,
      deckBaseY,
      archLift,
      westGroundY,
      eastGroundY,
    };
    specs.push(spec);

    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(cx, 0, bz);
    bridgeGroup.rotation.y = yaw;

    // 1. Cross-planks along entire span (incl. approach ramps)
    const plankStep = 0.44;
    const totalLength = halfSpan * 2;
    const plankCount = Math.floor(totalLength / plankStep);
    const plankGeo = new THREE.BoxGeometry(0.36, 0.12, halfWidth * 2);

    for (let i = 0; i <= plankCount; i++) {
      const lx = -halfSpan + (i / plankCount) * totalLength;
      const ly = evalBridgeHeightLocal(spec, lx);
      const nextLx = Math.min(halfSpan, lx + 0.35);
      const prevLx = Math.max(-halfSpan, lx - 0.35);
      const slopeAngle = Math.atan2(
        evalBridgeHeightLocal(spec, nextLx) - evalBridgeHeightLocal(spec, prevLx),
        nextLx - prevLx,
      );

      const plank = new THREE.Mesh(plankGeo, deckMat);
      plank.position.set(lx, ly - 0.06, 0);
      plank.rotation.z = slopeAngle;
      plank.castShadow = !isSoftwareGl;
      plank.receiveShadow = true;
      plank.userData.surfaceKind = 'wood';
      bridgeGroup.add(plank);
      raycastBlockers.push(plank);
    }

    // 2. Longitudinal timber stringers beneath the deck
    const beamSegs = 8;
    const segLen = totalLength / beamSegs;
    for (let i = 0; i < beamSegs; i++) {
      const lx0 = -halfSpan + i * segLen;
      const lx1 = lx0 + segLen;
      const y0 = evalBridgeHeightLocal(spec, lx0) - 0.18;
      const y1 = evalBridgeHeightLocal(spec, lx1) - 0.18;
      const midX = (lx0 + lx1) * 0.5;
      const midY = (y0 + y1) * 0.5;
      const len = Math.hypot(segLen, y1 - y0) + 0.08;
      const ang = Math.atan2(y1 - y0, segLen);

      [-1.15, 0, 1.15].forEach((lz) => {
        const beam = new THREE.Mesh(
          new THREE.BoxGeometry(len, 0.18, 0.18),
          beamMat,
        );
        beam.position.set(midX, midY, lz);
        beam.rotation.z = ang;
        beam.castShadow = !isSoftwareGl;
        beam.userData.surfaceKind = 'wood';
        bridgeGroup.add(beam);
        raycastBlockers.push(beam);
      });
    }

    // 3. Support pilings driven into the creek bed + wooden guardrails
    const postSpacing = 2.6;
    const postCount = Math.max(4, Math.floor((totalLength - 2.4) / postSpacing));
    const railSpanStart = -halfSpan + 1.2;
    const railSpanEnd = halfSpan - 1.2;

    const postPositions: number[] = [];
    for (let i = 0; i <= postCount; i++) {
      postPositions.push(
        railSpanStart + (i / postCount) * (railSpanEnd - railSpanStart),
      );
    }

    for (let i = 0; i < postPositions.length; i++) {
      const lx = postPositions[i];
      const deckY = evalBridgeHeightLocal(spec, lx);

      [-halfWidth + 0.08, halfWidth - 0.08].forEach((lz) => {
        // Vertical guardrail post + underwater pier piling
        const worldX = cx + lx * cosYaw + lz * sinYaw;
        const worldZ = bz - lx * sinYaw + lz * cosYaw;
        const bedY = groundHeightAt(worldX, worldZ) - 0.4;
        const topY = deckY + 1.02;
        const pilingH = topY - bedY;

        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.095, pilingH, 7),
          beamMat,
        );
        post.position.set(lx, bedY + pilingH * 0.5, lz);
        post.castShadow = !isSoftwareGl;
        post.receiveShadow = true;
        post.userData.surfaceKind = 'wood';
        bridgeGroup.add(post);
        raycastBlockers.push(post);

        // Iron post cap
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.095, 0.095, 0.04, 7),
          ironMat,
        );
        cap.position.set(lx, topY + 0.01, lz);
        bridgeGroup.add(cap);

        // Connect top & mid horizontal rails to next post
        if (i < postPositions.length - 1) {
          const nextLx = postPositions[i + 1];
          const nextDeckY = evalBridgeHeightLocal(spec, nextLx);
          const dx = nextLx - lx;
          const dy = nextDeckY - deckY;
          const rLen = Math.hypot(dx, dy) + 0.06;
          const rAng = Math.atan2(dy, dx);
          const midX = (lx + nextLx) * 0.5;
          const midDeckY = (deckY + nextDeckY) * 0.5;

          [0.52, 0.92].forEach((railH) => {
            const rail = new THREE.Mesh(
              new THREE.BoxGeometry(rLen, 0.085, 0.085),
              deckMat,
            );
            rail.position.set(midX, midDeckY + railH, lz);
            rail.rotation.z = rAng;
            rail.castShadow = !isSoftwareGl;
            rail.userData.surfaceKind = 'wood';
            bridgeGroup.add(rail);
            raycastBlockers.push(rail);
          });
        }
      });

      // Cross-brace timber under central creek piers
      if (deckY > groundHeightAt(cx + lx * cosYaw, bz - lx * sinYaw) + 0.7) {
        const brace = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, 0.16, halfWidth * 2),
          beamMat,
        );
        brace.position.set(lx, deckY - 0.52, 0);
        bridgeGroup.add(brace);
      }
    }

    // Add bank approach corner bollards to guide sightlines & prevent grazing rail clipping
    [railSpanStart, railSpanEnd].forEach((lx) => {
      [-halfWidth + 0.08, halfWidth - 0.08].forEach((lz) => {
        colliders.push({
          x: cx + lx * cosYaw + lz * sinYaw,
          z: bz - lx * sinYaw + lz * cosYaw,
          radius: 0.25,
        });
      });
    });

    group.add(bridgeGroup);
  }

  const getDeckHeightAt = (x: number, z: number): number | null => {
    for (const spec of specs) {
      const dx = x - spec.centerX;
      const dz = z - spec.centerZ;
      // Local coordinates in bridge space (rotation.y = yaw -> x_local = dx*cos - dz*sin, z_local = dx*sin + dz*cos)
      const lx = dx * spec.cosYaw - dz * spec.sinYaw;
      const lz = dx * spec.sinYaw + dz * spec.cosYaw;
      if (Math.abs(lx) <= spec.halfSpan && Math.abs(lz) <= spec.halfWidth) {
        return evalBridgeHeightLocal(spec, lx);
      }
    }
    return null;
  };

  const constrainToBridgeSides = (pos: THREE.Vector3): void => {
    for (const spec of specs) {
      const dx = pos.x - spec.centerX;
      const dz = pos.z - spec.centerZ;
      const lx = dx * spec.cosYaw - dz * spec.sinYaw;
      const lz = dx * spec.sinYaw + dz * spec.cosYaw;

      // Inside the bridge guardrail corridor: keep player between the wooden rails!
      if (
        Math.abs(lx) <= spec.halfSpan - 1.2 &&
        Math.abs(lz) <= spec.halfWidth + 0.25 &&
        pos.y >= evalBridgeHeightLocal(spec, lx) - 0.4
      ) {
        const railLimit = spec.halfWidth - 0.34;
        if (Math.abs(lz) > railLimit) {
          const clampedLz = Math.sign(lz) * railLimit;
          pos.x = spec.centerX + lx * spec.cosYaw + clampedLz * spec.sinYaw;
          pos.z = spec.centerZ - lx * spec.sinYaw + clampedLz * spec.cosYaw;
        }
      }
    }
  };

  return {
    group,
    raycastBlockers,
    colliders,
    getDeckHeightAt,
    constrainToBridgeSides,
  };
}

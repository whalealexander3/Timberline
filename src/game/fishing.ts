import * as THREE from 'three';
import { SoundEngine } from './audio';
import {
  PLAYABLE_RADIUS,
  WATER_LEVEL,
  creekCenterXAt,
  groundHeightAt,
  isRiverFrozen,
} from './terrain';
import {
  FishSpeciesId,
  FishingPhase,
  FishingSnapshot,
  TrophyGrade,
} from './types';

interface FishSpeciesSpec {
  id: FishSpeciesId;
  name: string;
  bodyColor: number;
  bellyColor: number;
  finColor: number;
  lengthScale: number;
  minWeightKg: number;
  maxWeightKg: number;
  baseScore: number;
  baseCredits: number;
  pullStrength: number;
}

const FISH_SPECIES: Record<FishSpeciesId, FishSpeciesSpec> = {
  brook_trout: {
    id: 'brook_trout',
    name: 'Brook Trout',
    bodyColor: 0x4b5d38,
    bellyColor: 0xd98b5f,
    finColor: 0xc2542d,
    lengthScale: 0.44,
    minWeightKg: 0.6,
    maxWeightKg: 1.8,
    baseScore: 95,
    baseCredits: 28,
    pullStrength: 0.85,
  },
  cutthroat: {
    id: 'cutthroat',
    name: 'Alpine Cutthroat',
    bodyColor: 0x767f58,
    bellyColor: 0xded8c8,
    finColor: 0xb93b2e,
    lengthScale: 0.52,
    minWeightKg: 1.1,
    maxWeightKg: 2.9,
    baseScore: 140,
    baseCredits: 40,
    pullStrength: 1.0,
  },
  kokanee: {
    id: 'kokanee',
    name: 'Silver Kokanee',
    bodyColor: 0x5c7f99,
    bellyColor: 0xe6edf2,
    finColor: 0x9aa9b8,
    lengthScale: 0.62,
    minWeightKg: 1.8,
    maxWeightKg: 4.2,
    baseScore: 195,
    baseCredits: 55,
    pullStrength: 1.18,
  },
  steelhead: {
    id: 'steelhead',
    name: 'King Steelhead',
    bodyColor: 0x4c6273,
    bellyColor: 0xd7dee3,
    finColor: 0xc76d7e,
    lengthScale: 0.8,
    minWeightKg: 3.4,
    maxWeightKg: 7.8,
    baseScore: 290,
    baseCredits: 85,
    pullStrength: 1.38,
  },
};

interface CreekFish {
  spec: FishSpeciesSpec;
  group: THREE.Group;
  tailPivot: THREE.Group;
  zBase: number;
  xOffset: number;
  speed: number;
  dir: 1 | -1;
  phase: number;
}

export interface FishCatchResult {
  speciesName: string;
  weightKg: number;
  grade: TrophyGrade;
  scoreAwarded: number;
  creditsAwarded: number;
}

const LINE_POINTS = 14;
const _tmpCastPoint = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();

function createFishMesh(spec: FishSpeciesSpec): {
  group: THREE.Group;
  tailPivot: THREE.Group;
} {
  const group = new THREE.Group();
  const s = spec.lengthScale;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.bodyColor,
    roughness: 0.36,
    metalness: 0.22,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: spec.bellyColor,
    roughness: 0.42,
    metalness: 0.12,
  });
  const finMat = new THREE.MeshStandardMaterial({
    color: spec.finColor,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });

  // Streamlined fish body along Z (+Z forward)
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.14 * s, 10, 8),
    bodyMat,
  );
  body.scale.set(0.55, 0.85, 2.2);
  group.add(body);

  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.115 * s, 8, 8),
    bellyMat,
  );
  belly.scale.set(0.52, 0.6, 1.9);
  belly.position.set(0, -0.04 * s, 0);
  group.add(belly);

  // Dorsal fin
  const dorsal = new THREE.Mesh(
    new THREE.ConeGeometry(0.06 * s, 0.14 * s, 4),
    finMat,
  );
  dorsal.rotation.x = -0.35;
  dorsal.scale.set(0.25, 1, 1.4);
  dorsal.position.set(0, 0.12 * s, -0.02 * s);
  group.add(dorsal);

  // Articulated tail fin
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -0.28 * s);
  const tailFin = new THREE.Mesh(
    new THREE.ConeGeometry(0.11 * s, 0.18 * s, 4),
    finMat,
  );
  tailFin.rotation.x = -Math.PI / 2;
  tailFin.scale.set(0.24, 1, 1.15);
  tailFin.position.z = -0.08 * s;
  tailPivot.add(tailFin);
  group.add(tailPivot);

  return { group, tailPivot };
}

export class FishingManager {
  public readonly group = new THREE.Group();

  private scene: THREE.Scene;
  private sound: SoundEngine;
  private creekFish: CreekFish[] = [];

  private bobberGroup: THREE.Group;
  private rippleRing: THREE.Mesh;
  private lineMesh: THREE.Line;
  private linePositions: Float32Array;
  private hookedFishGroup: THREE.Group;
  private hookedFishTail: THREE.Group;

  private phase: FishingPhase = 'idle';
  private canCast = false;
  private castFlightT = 1;
  private castStartPos = new THREE.Vector3();
  private bobberPos = new THREE.Vector3();
  private anchorWaterPos = new THREE.Vector3();
  private waitTimer = 0;
  private biteTimer = 0;
  private progress = 0;
  private tension = 0;
  private isThrashing = false;
  private thrashTimer = 0;
  private hookedSpec: FishSpeciesSpec | null = null;
  private hookedGrade: TrophyGrade = 'Silver';
  private hookedWeightKg = 1.2;
  private fishCaught = 0;
  private catchSeq = 0;
  private lastCatch: FishingSnapshot['lastCatch'] = null;
  private lastCatchBannerTimer = 0;
  private reelSoundAccum = 0;
  private splashAccum = 0;

  constructor(scene: THREE.Scene, sound: SoundEngine) {
    this.scene = scene;
    this.sound = sound;
    this.scene.add(this.group);

    // 1. Spawn ambient 3D swimming creek fish along river channel
    const speciesPool: FishSpeciesId[] = [
      'brook_trout',
      'cutthroat',
      'brook_trout',
      'kokanee',
      'cutthroat',
      'steelhead',
    ];
    for (let i = 0; i < 16; i++) {
      const z = -98 + i * 13 + (Math.random() - 0.5) * 4;
      const spec = FISH_SPECIES[speciesPool[i % speciesPool.length]];
      const xOff = (Math.random() - 0.5) * 5.0;
      const cx = creekCenterXAt(z) + xOff;
      if (groundHeightAt(cx, z) < WATER_LEVEL - 0.14) {
        const mesh = createFishMesh(spec);
        mesh.group.position.set(cx, WATER_LEVEL - 0.24 - Math.random() * 0.18, z);
        this.group.add(mesh.group);
        this.creekFish.push({
          spec,
          group: mesh.group,
          tailPivot: mesh.tailPivot,
          zBase: z,
          xOffset: xOff,
          speed: 0.7 + Math.random() * 0.9,
          dir: i % 2 === 0 ? 1 : -1,
          phase: Math.random() * Math.PI * 2,
        });
      }
    }

    // 2. Classic red-and-white bobber
    this.bobberGroup = new THREE.Group();
    const redHalf = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.35 }),
    );
    this.bobberGroup.add(redHalf);
    const whiteHalf = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.055,
        10,
        8,
        0,
        Math.PI * 2,
        Math.PI * 0.5,
        Math.PI * 0.5,
      ),
      new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.4 }),
    );
    this.bobberGroup.add(whiteHalf);
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.12, 6),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }),
    );
    pin.position.y = 0.05;
    this.bobberGroup.add(pin);
    this.bobberGroup.visible = false;
    this.group.add(this.bobberGroup);

    // 3. Water ripple ring around bobber
    const rippleGeo = new THREE.RingGeometry(0.11, 0.16, 20);
    rippleGeo.rotateX(-Math.PI / 2);
    this.rippleRing = new THREE.Mesh(
      rippleGeo,
      new THREE.MeshBasicMaterial({
        color: 0xe6f2f5,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    );
    this.rippleRing.visible = false;
    this.group.add(this.rippleRing);

    // 4. Hooked fighting fish mesh under the bobber during reel
    const hookedMesh = createFishMesh(FISH_SPECIES.steelhead);
    this.hookedFishGroup = hookedMesh.group;
    this.hookedFishTail = hookedMesh.tailPivot;
    this.hookedFishGroup.visible = false;
    this.group.add(this.hookedFishGroup);

    // 5. Dynamic 3D fishing line connecting rod tip to bobber
    this.linePositions = new Float32Array(LINE_POINTS * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.linePositions, 3),
    );
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xdbe6ec,
      transparent: true,
      opacity: 0.72,
    });
    this.lineMesh = new THREE.Line(lineGeo, lineMat);
    this.lineMesh.frustumCulled = false;
    this.lineMesh.visible = false;
    this.group.add(this.lineMesh);
  }

  public setWorldVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public resetSession(): void {
    this.cancelCast(true);
    this.fishCaught = 0;
    this.lastCatch = null;
    this.lastCatchBannerTimer = 0;
  }

  public getPhase(): FishingPhase {
    return this.phase;
  }

  public getFishCaught(): number {
    return this.fishCaught;
  }

  public setFishCaught(count: number): void {
    this.fishCaught = Math.max(0, Math.floor(count));
  }

  public getTension(): number {
    return this.tension;
  }

  public isActiveCast(): boolean {
    return this.phase !== 'idle';
  }

  public getSnapshot(): FishingSnapshot {
    return {
      phase: this.phase,
      canCast: this.canCast,
      progress: Math.round(this.progress),
      tension: Number(this.tension.toFixed(2)),
      isThrashing: this.isThrashing,
      hookedFishName: this.hookedSpec ? this.hookedSpec.name : null,
      lastCatch: this.lastCatchBannerTimer > 0 ? this.lastCatch : null,
    };
  }

  /**
   * Checks if player camera ray points toward fishable creek water within 26m.
   */
  public findWaterCastPoint(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    out = new THREE.Vector3(),
  ): boolean {
    // 1. Direct ray intersection with water plane (y = WATER_LEVEL)
    if (rayDir.y < -0.025) {
      const t = (WATER_LEVEL - rayOrigin.y) / rayDir.y;
      if (t >= 2.2 && t <= 27) {
        const hx = rayOrigin.x + rayDir.x * t;
        const hz = rayOrigin.z + rayDir.z * t;
        if (
          Math.hypot(hx, hz) < PLAYABLE_RADIUS - 2 &&
          groundHeightAt(hx, hz) < WATER_LEVEL - 0.12
        ) {
          out.set(hx, WATER_LEVEL, hz);
          return true;
        }
      }
    }

    // 2. Fallback sweep along horizontal aim ray (6m..22m) so looking out across the creek catches water nicely
    _tmpDir.set(rayDir.x, 0, rayDir.z);
    if (_tmpDir.lengthSq() > 0.0001) {
      _tmpDir.normalize();
      for (let dist = 5; dist <= 22; dist += 2.0) {
        const cx = rayOrigin.x + _tmpDir.x * dist;
        const cz = rayOrigin.z + _tmpDir.z * dist;
        if (
          Math.hypot(cx, cz) < PLAYABLE_RADIUS - 2 &&
          groundHeightAt(cx, cz) < WATER_LEVEL - 0.16
        ) {
          out.set(cx, WATER_LEVEL, cz);
          return true;
        }
      }
    }

    return false;
  }

  public updateCastReadiness(
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
  ): void {
    this.canCast =
      !isRiverFrozen() &&
      this.phase === 'idle' &&
      this.findWaterCastPoint(rayOrigin, rayDir, _tmpCastPoint);
  }

  public castLine(
    rodTipWorld: THREE.Vector3,
    rayOrigin: THREE.Vector3,
    rayDir: THREE.Vector3,
    hasProTackle: boolean,
  ): boolean {
    if (isRiverFrozen() || this.phase !== 'idle') return false;
    if (!this.findWaterCastPoint(rayOrigin, rayDir, _tmpCastPoint)) {
      return false;
    }

    this.sound.playCastWhoosh();
    this.phase = 'waiting';
    this.castFlightT = 0;
    this.castStartPos.copy(rodTipWorld);
    this.bobberPos.copy(rodTipWorld);
    this.anchorWaterPos.copy(_tmpCastPoint);
    this.waitTimer = hasProTackle
      ? 1.6 + Math.random() * 1.9
      : 2.5 + Math.random() * 3.0;
    this.biteTimer = 0;
    this.progress = 0;
    this.tension = 0;
    this.isThrashing = false;
    this.hookedSpec = null;

    this.bobberGroup.position.copy(this.bobberPos);
    this.bobberGroup.visible = true;
    this.rippleRing.visible = false;
    this.hookedFishGroup.visible = false;
    this.lineMesh.visible = true;
    this.canCast = false;
    return true;
  }

  public hookFish(): boolean {
    if (this.phase !== 'bite') return false;
    this.phase = 'reeling';
    this.progress = 18;
    this.tension = 0.22;
    this.isThrashing = false;
    this.thrashTimer = 1.2 + Math.random() * 0.9;
    this.hookedFishGroup.visible = true;
    this.sound.playWaterSplash(1.0);
    return true;
  }

  public cancelCast(silent = false): void {
    if (this.phase === 'idle' && !this.bobberGroup.visible) return;
    if (!silent) {
      this.sound.playCastWhoosh();
    }
    this.phase = 'idle';
    this.castFlightT = 1;
    this.waitTimer = 0;
    this.biteTimer = 0;
    this.progress = 0;
    this.tension = 0;
    this.isThrashing = false;
    this.hookedSpec = null;
    this.bobberGroup.visible = false;
    this.rippleRing.visible = false;
    this.hookedFishGroup.visible = false;
    this.lineMesh.visible = false;
  }

  private rollHookedFish(hasProTackle: boolean): void {
    const roll = Math.random();
    let spec: FishSpeciesSpec;
    if (roll > (hasProTackle ? 0.72 : 0.86)) {
      spec = FISH_SPECIES.steelhead;
    } else if (roll > (hasProTackle ? 0.45 : 0.6)) {
      spec = FISH_SPECIES.kokanee;
    } else if (roll > 0.24) {
      spec = FISH_SPECIES.cutthroat;
    } else {
      spec = FISH_SPECIES.brook_trout;
    }

    const gradeRoll = Math.random() + (hasProTackle ? 0.14 : 0);
    let grade: TrophyGrade = 'Bronze';
    let weightT = 0.15 + Math.random() * 0.25;
    if (gradeRoll > 0.94) {
      grade = 'Diamond';
      weightT = 0.86 + Math.random() * 0.14;
    } else if (gradeRoll > 0.72) {
      grade = 'Gold';
      weightT = 0.62 + Math.random() * 0.24;
    } else if (gradeRoll > 0.38) {
      grade = 'Silver';
      weightT = 0.38 + Math.random() * 0.24;
    }

    this.hookedSpec = spec;
    this.hookedGrade = grade;
    this.hookedWeightKg = Number(
      THREE.MathUtils.lerp(spec.minWeightKg, spec.maxWeightKg, weightT).toFixed(2),
    );
  }

  public update(
    elapsed: number,
    delta: number,
    rodTipWorld: THREE.Vector3,
    playerPos: THREE.Vector3,
    isReelingInput: boolean,
    hasProTackle: boolean,
  ): {
    caught: FishCatchResult | null;
    snapped: boolean;
    biteStarted: boolean;
  } {
    let caught: FishCatchResult | null = null;
    let snapped = false;
    let biteStarted = false;

    if (this.lastCatchBannerTimer > 0) {
      this.lastCatchBannerTimer = Math.max(0, this.lastCatchBannerTimer - delta);
    }

    // 1. Animate ambient creek fish swimming gracefully in open water (hidden under solid ice)
    const frozen = isRiverFrozen();
    for (const f of this.creekFish) {
      f.group.visible = !frozen;
      if (frozen) continue;
      const z =
        f.zBase + Math.sin(elapsed * 0.38 * f.speed + f.phase) * 5.2 * f.dir;
      const dz =
        Math.cos(elapsed * 0.38 * f.speed + f.phase) * 5.2 * 0.38 * f.speed * f.dir;
      const x =
        creekCenterXAt(z) +
        f.xOffset +
        Math.sin(elapsed * 0.6 + f.phase) * 0.8;
      const dx =
        Math.cos(z * 0.032) * 0.032 * 24 * dz -
        Math.sin(z * 0.014) * 0.014 * 12 * dz +
        Math.cos(elapsed * 0.6 + f.phase) * 0.8 * 0.6;
      f.group.position.set(x, WATER_LEVEL - 0.26, z);
      f.group.rotation.y = Math.atan2(dx, dz);
      f.tailPivot.rotation.y = Math.sin(elapsed * (6.5 + f.speed * 2) + f.phase) * 0.38;
    }

    if (this.phase === 'idle') {
      return { caught, snapped, biteStarted };
    }

    // 2. Cast flight arc -> splash onto water
    if (this.castFlightT < 1) {
      this.castFlightT = Math.min(1, this.castFlightT + delta / 0.36);
      const t = this.castFlightT;
      this.bobberPos.lerpVectors(this.castStartPos, this.anchorWaterPos, t);
      this.bobberPos.y += Math.sin(t * Math.PI) * 1.45;
      if (this.castFlightT >= 1) {
        this.sound.playWaterSplash(0.75);
        this.rippleRing.visible = true;
      }
    } else if (this.phase === 'waiting') {
      // Gentle bob on water
      this.bobberPos.set(
        this.anchorWaterPos.x,
        WATER_LEVEL + 0.025 + Math.sin(elapsed * 3.1) * 0.018,
        this.anchorWaterPos.z,
      );
      const rp = (elapsed * 0.9) % 1;
      this.rippleRing.position.set(this.bobberPos.x, WATER_LEVEL + 0.02, this.bobberPos.z);
      this.rippleRing.scale.setScalar(0.8 + rp * 2.2);
      (this.rippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - rp) * 0.45;

      this.waitTimer -= delta;
      if (this.waitTimer <= 0) {
        this.rollHookedFish(hasProTackle);
        this.phase = 'bite';
        this.biteTimer = hasProTackle ? 3.1 : 2.6;
        this.sound.playFishBite();
        biteStarted = true;
      }
    } else if (this.phase === 'bite') {
      // Sharp dips & splashing ripples
      const dip = Math.sin(elapsed * 22) * 0.065;
      this.bobberPos.set(
        this.anchorWaterPos.x + Math.sin(elapsed * 14) * 0.08,
        WATER_LEVEL - 0.04 + dip,
        this.anchorWaterPos.z + Math.cos(elapsed * 14) * 0.08,
      );
      const rp = (elapsed * 2.6) % 1;
      this.rippleRing.position.set(this.bobberPos.x, WATER_LEVEL + 0.025, this.bobberPos.z);
      this.rippleRing.scale.setScalar(1.0 + rp * 3.6);
      (this.rippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - rp) * 0.72;

      this.biteTimer -= delta;
      if (this.biteTimer <= 0) {
        // Missed window — stay cast & wait for next strike
        this.phase = 'waiting';
        this.hookedSpec = null;
        this.waitTimer = 2.0 + Math.random() * 2.2;
      }
    } else if (this.phase === 'reeling') {
      const pullStrength = this.hookedSpec?.pullStrength ?? 1.0;
      const tackleBonus = hasProTackle ? 0.76 : 1.0;

      // Alternate calm swim and energetic thrashing bursts
      this.thrashTimer -= delta;
      if (this.thrashTimer <= 0) {
        this.isThrashing = !this.isThrashing;
        this.thrashTimer = this.isThrashing
          ? 0.85 + Math.random() * 0.5
          : 1.25 + Math.random() * 0.9;
        if (this.isThrashing) {
          this.sound.playWaterSplash(0.85);
        }
      }

      if (isReelingInput) {
        const gainRate = (this.isThrashing ? 11 : 27) / Math.sqrt(pullStrength);
        const tensionRise =
          (this.isThrashing ? 0.68 : 0.24) * pullStrength * tackleBonus;
        this.progress = Math.min(100, this.progress + gainRate * delta);
        this.tension = Math.min(1.0, this.tension + tensionRise * delta);

        this.reelSoundAccum += delta;
        if (this.reelSoundAccum > 0.095) {
          this.reelSoundAccum = 0;
          this.sound.playReelTick();
        }
      } else {
        const slipRate = (this.isThrashing ? 11 : 5.5) * pullStrength;
        this.progress = Math.max(4, this.progress - slipRate * delta);
        this.tension = Math.max(0.05, this.tension - 0.54 * delta);
      }

      // Line Snap check
      if (this.tension >= 1.0) {
        snapped = true;
        this.sound.playLineSnap();
        this.cancelCast(true);
        return { caught, snapped, biteStarted };
      }

      // Catch Landed check!
      if (this.progress >= 100 && this.hookedSpec) {
        const gradeMult =
          this.hookedGrade === 'Diamond'
            ? 1.75
            : this.hookedGrade === 'Gold'
              ? 1.38
              : this.hookedGrade === 'Silver'
                ? 1.15
                : 1.0;
        const scoreAwarded = Math.round(this.hookedSpec.baseScore * gradeMult);
        const creditsAwarded = Math.round(this.hookedSpec.baseCredits * gradeMult);

        this.fishCaught++;
        caught = {
          speciesName: this.hookedSpec.name,
          weightKg: this.hookedWeightKg,
          grade: this.hookedGrade,
          scoreAwarded,
          creditsAwarded,
        };
        this.lastCatch = {
          id: ++this.catchSeq,
          ...caught,
        };
        this.lastCatchBannerTimer = 4.0;
        this.sound.playWaterSplash(1.1);
        this.sound.playHarvestChime();
        this.cancelCast(true);
        return { caught, snapped, biteStarted };
      }

      // Pull bobber + hooked fish steadily toward player along water surface
      const pullT = THREE.MathUtils.clamp((this.progress - 12) / 96, 0, 0.88);
      const thrashWiggle = this.isThrashing
        ? Math.sin(elapsed * 18) * 0.55
        : Math.sin(elapsed * 4.5) * 0.22;
      const toPlayerX = playerPos.x - this.anchorWaterPos.x;
      const toPlayerZ = playerPos.z - this.anchorWaterPos.z;
      const lenXZ = Math.hypot(toPlayerX, toPlayerZ) || 1;
      const perpX = -toPlayerZ / lenXZ;
      const perpZ = toPlayerX / lenXZ;

      const curX = this.anchorWaterPos.x + toPlayerX * pullT + perpX * thrashWiggle;
      const curZ = this.anchorWaterPos.z + toPlayerZ * pullT + perpZ * thrashWiggle;
      this.bobberPos.set(
        curX,
        WATER_LEVEL - 0.03 + Math.sin(elapsed * 16) * 0.035,
        curZ,
      );

      this.hookedFishGroup.position.set(curX, WATER_LEVEL - 0.14, curZ);
      this.hookedFishGroup.rotation.y =
        Math.atan2(toPlayerX, toPlayerZ) + Math.sin(elapsed * 12) * 0.35;
      this.hookedFishTail.rotation.y = Math.sin(elapsed * 22) * 0.55;

      const rp = (elapsed * (this.isThrashing ? 3.2 : 1.8)) % 1;
      this.rippleRing.position.set(curX, WATER_LEVEL + 0.025, curZ);
      this.rippleRing.scale.setScalar(1.0 + rp * 3.8);
      (this.rippleRing.material as THREE.MeshBasicMaterial).opacity = (1 - rp) * 0.72;

      this.splashAccum += delta;
      if (this.isThrashing && this.splashAccum > 0.42) {
        this.splashAccum = 0;
        this.sound.playWaterSplash(0.5);
      }
    }

    // 3. Sync bobber transform & 3D fishing line curve from rod tip -> bobber
    this.bobberGroup.position.copy(this.bobberPos);
    const sag =
      this.phase === 'reeling' && isReelingInput
        ? 0.04
        : this.castFlightT < 1
          ? 0.18
          : 0.32;
    for (let i = 0; i < LINE_POINTS; i++) {
      const t = i / (LINE_POINTS - 1);
      const px = THREE.MathUtils.lerp(rodTipWorld.x, this.bobberPos.x, t);
      const py =
        THREE.MathUtils.lerp(rodTipWorld.y, this.bobberPos.y + 0.05, t) -
        Math.sin(t * Math.PI) * sag;
      const pz = THREE.MathUtils.lerp(rodTipWorld.z, this.bobberPos.z, t);
      this.linePositions[i * 3] = px;
      this.linePositions[i * 3 + 1] = py;
      this.linePositions[i * 3 + 2] = pz;
    }
    this.lineMesh.geometry.attributes.position.needsUpdate = true;

    return { caught, snapped, biteStarted };
  }
}

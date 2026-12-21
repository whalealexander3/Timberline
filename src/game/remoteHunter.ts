import * as THREE from 'three';
import { HunterRig, createHunterModel } from './models';
import { RemotePlayerState } from './multiplayerTypes';

export interface RemoteHunterVisual {
  id: string;
  rig: HunterRig;
  labelSprite: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  labelTex: THREE.CanvasTexture;
  currentName: string;
  targetPos: THREE.Vector3;
  pos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  pitch: number;
  targetPitch: number;
  walkPhase: number;
  state: RemotePlayerState;
  muzzleFlashTimer: number;
}

function drawNameplate(
  canvas: HTMLCanvasElement,
  name: string,
  color: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(17, 21, 18, 0.84)';
  ctx.fillRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#f4f1ea';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 18), canvas.width / 2, canvas.height / 2 + 1);
}

export function createRemoteHunterVisual(
  state: RemotePlayerState,
  isSoftwareGl: boolean,
): RemoteHunterVisual {
  const rig = createHunterModel(isSoftwareGl);
  rig.root.visible = true;

  // Tint torso vest mesh (second mesh child added inside torsoPivot) to peer color
  const vestColor = new THREE.Color(state.color);
  rig.torsoPivot.traverse((child) => {
    if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
      if (child.material.color.getHex() === 0xd96b18) {
        const cloned = child.material.clone();
        cloned.color.copy(vestColor);
        child.material = cloned;
      }
    }
  });

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  drawNameplate(canvas, state.name, state.color);
  const labelTex = new THREE.CanvasTexture(canvas);
  labelTex.colorSpace = THREE.SRGBColorSpace;

  const labelMat = new THREE.SpriteMaterial({
    map: labelTex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 2.22, 0);
  labelSprite.scale.set(1.55, 0.39, 1);
  rig.root.add(labelSprite);

  const pos = new THREE.Vector3(state.x, state.y, state.z);
  rig.root.position.copy(pos);
  rig.root.rotation.y = state.yaw;

  return {
    id: state.id,
    rig,
    labelSprite,
    labelMat,
    labelTex,
    currentName: state.name,
    targetPos: pos.clone(),
    pos,
    yaw: state.yaw,
    targetYaw: state.yaw,
    pitch: state.pitch,
    targetPitch: state.pitch,
    walkPhase: 0,
    state: { ...state },
    muzzleFlashTimer: 0,
  };
}

export function updateRemoteHunterVisual(
  visual: RemoteHunterVisual,
  delta: number,
  localLocation: 'title' | 'field' | 'lodge',
  cameraPos: THREE.Vector3,
): void {
  const visible =
    visual.state.location === localLocation ||
    (localLocation === 'title' && visual.state.location === 'field');
  visual.rig.root.visible = visible;
  if (!visible) return;

  if (visual.pos.distanceToSquared(visual.targetPos) > 400) {
    visual.pos.copy(visual.targetPos);
  } else {
    visual.pos.lerp(visual.targetPos, Math.min(1, delta * 12));
  }
  let diff = visual.targetYaw - visual.yaw;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  visual.yaw += diff * Math.min(1, delta * 12);
  visual.pitch = THREE.MathUtils.damp(visual.pitch, visual.targetPitch, 12, delta);

  visual.rig.root.position.copy(visual.pos);
  visual.rig.root.rotation.y = visual.yaw;

  const isLodge = visual.state.location === 'lodge';
  visual.rig.headGroup.visible = true;
  visual.rig.packGroup.visible = !isLodge;
  visual.rig.armsPivot.visible = !isLodge;
  visual.rig.rifle.group.visible = !isLodge && visual.state.weapon === 'rifle';
  visual.rig.crossbow.group.visible = !isLodge && visual.state.weapon === 'crossbow';
  visual.rig.blowgun.group.visible = !isLodge && visual.state.weapon === 'blowgun';
  visual.rig.fishingRod.group.visible = !isLodge && visual.state.weapon === 'rod';

  if (visual.state.isMoving && visual.state.isGrounded) {
    visual.walkPhase += delta * (visual.state.isSprinting ? 12 : 7.5);
  }
  const crouchDrop = visual.state.isCrouching ? 0.24 : 0;
  const strideBob =
    visual.state.isMoving && visual.state.isGrounded
      ? Math.abs(Math.sin(visual.walkPhase)) * 0.045
      : 0;
  visual.rig.hipsPivot.position.y = 0.88 - crouchDrop + strideBob;
  visual.rig.torsoPivot.rotation.x = visual.state.isCrouching ? -0.18 : 0.02;

  const crouchLegBias = visual.state.isCrouching ? 0.34 : 0;
  const legSwing =
    visual.state.isMoving && visual.state.isGrounded
      ? Math.sin(visual.walkPhase) * (visual.state.isSprinting ? 0.72 : 0.44)
      : 0;
  const leftLegTarget = visual.state.isGrounded ? crouchLegBias + legSwing : 0.28;
  const rightLegTarget = visual.state.isGrounded ? crouchLegBias - legSwing : -0.22;
  visual.rig.leftLeg.rotation.x = THREE.MathUtils.damp(
    visual.rig.leftLeg.rotation.x,
    leftLegTarget,
    14,
    delta,
  );
  visual.rig.rightLeg.rotation.x = THREE.MathUtils.damp(
    visual.rig.rightLeg.rotation.x,
    rightLegTarget,
    14,
    delta,
  );
  visual.rig.headGroup.rotation.x = THREE.MathUtils.clamp(
    visual.pitch * 0.55,
    -0.5,
    0.5,
  );
  visual.rig.armsPivot.rotation.x = THREE.MathUtils.clamp(
    visual.pitch * 0.75,
    -0.75,
    0.75,
  );

  if (visual.muzzleFlashTimer > 0) {
    visual.muzzleFlashTimer = Math.max(0, visual.muzzleFlashTimer - delta);
    const mat = visual.rig.rifle.muzzleFlash.material as THREE.MeshBasicMaterial;
    mat.opacity = visual.muzzleFlashTimer / 0.09;
    visual.rig.rifle.muzzleFlash.rotation.z += delta * 40;
  } else {
    (visual.rig.rifle.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
  }

  // Keep nameplate readable without dominating close-up or distant views
  const dist = visual.pos.distanceTo(cameraPos);
  visual.labelSprite.visible = dist < 110;
  const scaleFactor = THREE.MathUtils.clamp(dist * 0.06, 0.8, 2.2);
  visual.labelSprite.scale.set(1.35 * scaleFactor, 0.34 * scaleFactor, 1);
  visual.labelSprite.position.y = 2.15 + (scaleFactor - 0.8) * 0.25;
}

export function disposeRemoteHunterVisual(
  visual: RemoteHunterVisual,
  scene: THREE.Scene,
): void {
  scene.remove(visual.rig.root);
  visual.rig.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.material instanceof THREE.Material) {
        obj.material.dispose();
      }
      obj.geometry?.dispose();
    }
  });
  visual.labelTex.dispose();
  visual.labelMat.dispose();
}

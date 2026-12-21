import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  BulletHoleManager,
  BulletSurfaceKind,
  createBulletHoleManager,
} from './bulletHoles';
import { EnvironmentHandle, buildEnvironment } from './environment';
import { FishingManager } from './fishing';
import { LodgeHandle, buildLodge } from './lodge';
import { MultiplayerClient } from './multiplayerClient';
import {
  ChatEntry,
  MultiplayerSnapshot,
  PlayerLocation,
  RemotePlayerState,
  RoomSummary,
  ServerMessage,
  SyncedAnimalSnapshot,
} from './multiplayerTypes';
import {
  RemoteHunterVisual,
  createRemoteHunterVisual,
  disposeRemoteHunterVisual,
  updateRemoteHunterVisual,
} from './remoteHunter';
import {
  AnimalRig,
  BlowgunRig,
  CrossbowRig,
  FishingRodRig,
  HunterRig,
  PoacherRig,
  RifleRig,
  createAnimalModel,
  createBlowgun,
  createBlowgunDartMesh,
  createCrossbow,
  createCrossbowBoltMesh,
  createFishingRod,
  createHunterModel,
  createHuntingRifle,
  createPoacherModel,
} from './models';
import {
  CAMP_SAFEZONE_CENTER,
  CAMP_SAFEZONE_RADIUS,
  PLAYABLE_RADIUS,
  PLAYER_OVERLOOK,
  WATER_LEVEL,
  creekCenterXAt,
  createTerrainMesh,
  groundHeightAt,
  groundSlopeAt,
  isInCampSafezone,
  isRiverFrozen,
  setActiveMapId,
} from './terrain';
import { CONSUMABLE_CATALOG, UPGRADE_CATALOG } from './shopCatalog';
import { MAP_CONFIGS, SPECIES_META, VALID_MAP_IDS } from './worldCatalog';
import {
  AnimalState,
  BagItem,
  CompassMarker,
  ConsumableId,
  GameMode,
  HitFeedback,
  HitZone,
  HudSnapshot,
  MapId,
  MinimapMarker,
  MinimapSnapshot,
  MountedSlot,
  NearbyInteractable,
  NpcDialogueData,
  NpcId,
  SaveFilePayload,
  SaveLocation,
  SaveSlotEntry,
  SpeciesId,
  TimeOfDay,
  TrophyGrade,
  TrophyRecord,
  UpgradeId,
  WeaponId,
} from './types';

interface ActiveAnimal {
  id: string;
  species: SpeciesId;
  speciesName: string;
  trophyFactor: number;
  grade: TrophyGrade;
  basePoints: number;
  hp: number;
  maxHp: number;
  state: AnimalState;
  stateTimer: number;
  rig: AnimalRig;
  pos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  speed: number;
  walkPhase: number;
  alertness: number;
  attractTarget: THREE.Vector3 | null;
  claimed: boolean;
  despawnTimer: number;
  lastTrackDist: number;
  killedZone: HitZone;
  killedDist: number;
  deathTimer: number;
  deathSide: number;
  deathStartY: number;
  deathDustSpawned: boolean;
  netTargetPos?: THREE.Vector3;
  attackCooldown?: number;
}

interface PoacherSquad {
  id: string;
  homeCenter: THREE.Vector3;
  waypoints: THREE.Vector3[];
  waypointIdx: number;
  leaderPos: THREE.Vector3;
  heading: number;
  pauseTimer: number;
  alertTimer: number;
  alertTarget: THREE.Vector3 | null;
}

interface ActivePoacher {
  id: string;
  squadId: string;
  formationSlot: number;
  lateralOffset: number;
  trailOffset: number;
  rig: PoacherRig;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  hp: number;
  alive: boolean;
  fireCooldown: number;
  aimDelay: number;
  walkPhase: number;
  muzzleFlashTimer: number;
  respawnTimer: number;
  deathTimer: number;
  deathSide: number;
  deathDustSpawned: boolean;
  deadLooted: boolean;
  despawnTimer: number;
}

interface ActiveCreditDrop {
  id: string;
  poacherId: string;
  amount: number;
  pos: THREE.Vector3;
  group: THREE.Group;
  ring: THREE.Mesh;
  pouch: THREE.Group;
  age: number;
}

interface BulletTracer {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  age: number;
  maxAge: number;
}

interface DustBurst {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

interface TrackSign {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  species: SpeciesId;
  age: number;
}

interface ActiveProjectile {
  kind: 'bolt' | 'dart';
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  age: number;
  maxAge: number;
  vitalDmg: number;
  bodyDmg: number;
}

const WEAPON_SPECS: Record<
  WeaponId,
  {
    name: string;
    maxAmmo: number;
    reloadTime: number;
    fireCooldown: number;
    scopedFov: number;
    spookRadius: number;
    vitalDmg: number;
    bodyDmg: number;
    recoilPitch: number;
    recoilKickZ: number;
  }
> = {
  rifle: {
    name: 'Bolt Rifle',
    maxAmmo: 4,
    reloadTime: 1.35,
    fireCooldown: 0.72,
    scopedFov: 15,
    spookRadius: 105,
    vitalDmg: 140,
    bodyDmg: 58,
    recoilPitch: 0.024,
    recoilKickZ: 0.095,
  },
  crossbow: {
    name: 'Crossbow',
    maxAmmo: 1,
    reloadTime: 1.0,
    fireCooldown: 0.35,
    scopedFov: 32,
    spookRadius: 24,
    vitalDmg: 150,
    bodyDmg: 72,
    recoilPitch: 0.014,
    recoilKickZ: 0.055,
  },
  blowgun: {
    name: 'Blowgun',
    maxAmmo: 6,
    reloadTime: 1.15,
    fireCooldown: 0.42,
    scopedFov: 48,
    spookRadius: 9,
    vitalDmg: 125,
    bodyDmg: 54,
    recoilPitch: 0.004,
    recoilKickZ: 0.02,
  },
  rod: {
    name: 'Fishing Rod',
    maxAmmo: 1,
    reloadTime: 0.4,
    fireCooldown: 0.25,
    scopedFov: 68,
    spookRadius: 0,
    vitalDmg: 0,
    bodyDmg: 0,
    recoilPitch: 0,
    recoilKickZ: 0,
  },
};

const EXPEDITION_DURATION = 180; // 3 minutes
const HIGH_SCORE_KEY = 'timberline_high_score_v1';
const TROPHIES_KEY = 'timberline_trophies_v1';
const MOUNTED_KEY = 'timberline_mounted_v1';
const CREDITS_KEY = 'timberline_credits_v1';
const UPGRADES_KEY = 'timberline_upgrades_v1';
const BAG_KEY = 'timberline_bag_v1';
const BANDAGES_KEY = 'timberline_bandages_v1';
const SAVE_SLOTS_KEY = 'timberline_save_slots_v1';
const MAX_SAVE_SLOTS = 3;
const BASE_MAX_HP = 50;
const BEAR_DAMAGE = 5;
const BEAR_ATTACK_COOLDOWN = 1.05;
const BEAR_ATTACK_RANGE = 5.0;
const BEAR_VERTICAL_ATTACK_RANGE = 3.2;
const BEAR_SHOT_AGGRO_RADIUS = 26;
const BEAR_DISENGAGE_DIST = 34;
const POACHER_SQUAD_COUNT = 3;
const POACHER_SQUAD_SIZE = 3;
const POACHER_AGGRO_RANGE = 15.0;
const POACHER_DAMAGE = 6;
const POACHER_FIRE_COOLDOWN = 1.35;
const POACHER_MAX_HP = 90;
const POACHER_FORMATION_OFFSETS: ReadonlyArray<{ lateral: number; trail: number }> = [
  { lateral: 0, trail: 0 },
  { lateral: -2.4, trail: 2.0 },
  { lateral: 2.4, trail: 2.0 },
];
const LOOT_INTERACT_RANGE = 4.8;
const LOOT_AUTO_PICKUP_RANGE = 2.2;

// Module-level reusable math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _negZ = new THREE.Vector3(0, 0, -1);
const _projQuat = new THREE.Quaternion();
const _hitNormal = new THREE.Vector3();
const _localHitPoint = new THREE.Vector3();
const _localHitNormal = new THREE.Vector3();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _n1 = new THREE.Matrix3();
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class HuntingEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private onTrophyAdded: (records: TrophyRecord[]) => void;
  private onMountsChanged: (mounts: MountedSlot[]) => void;
  private onPlaqueInteract: (slotIndex: number) => void;
  private onShopInteract: () => void;
  private onNpcInteract: (dialogue: NpcDialogueData) => void;
  private onMultiplayerUpdate?: (mp: MultiplayerSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private env: EnvironmentHandle;
  private lodge: LodgeHandle;
  private terrainMesh: THREE.Mesh;
  private bulletHoles: BulletHoleManager;
  private rifle: RifleRig;
  private crossbow: CrossbowRig;
  private blowgun: BlowgunRig;
  private fishingRod: FishingRodRig;
  private hunter: HunterRig;
  private fishing: FishingManager;
  private sound = new SoundEngine();

  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;

  // Game state
  private phase: HudSnapshot['phase'] = 'title';
  private mode: GameMode = 'expedition';
  private mapId: MapId = 'timberline';
  private timeOfDay: TimeOfDay = 'dawn';
  private score = 0;
  private highScore = 0;
  private credits = 250;
  private upgrades: UpgradeId[] = [];
  private bag: BagItem[] = [];
  private bagSeq = 0;
  private scentMaskRemaining = 0;
  private matchAmmoRemaining = 0;
  private hp = BASE_MAX_HP;
  private bandages = 1;
  private damageFlash = 0;
  private isKnockedOut = false;
  private knockoutReason: 'bear' | 'poacher' | null = null;
  private wasInSafezone = true;
  private harvests = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private timeRemaining = EXPEDITION_DURATION;
  private trophies: TrophyRecord[] = [];
  private mountedTrophies: MountedSlot[] = [];
  private aimedPlaqueIndex: number | null = null;
  private lastHit: HitFeedback | null = null;
  private hitFeedbackTimer = 0;
  private hitCounter = 0;

  // Player kinematics
  private playerPos = new THREE.Vector3(0, 3, 14);
  private velocityY = 0;
  private isGrounded = true;
  private yaw = 0; // 0 faces -Z
  private pitch = -0.03;
  private eyeHeight = 1.72;
  private camDistance = 0;
  private stamina = 1;
  private breathMeter = 1;
  private isCrouching = false;
  private isScoped = false;
  private isThirdPerson = false;
  private isHoldingBreath = false;
  private walkBob = 0;
  private stepAccum = 0;

  // Weapon state
  private weapon: WeaponId = 'rifle';
  private weaponAmmo: Record<WeaponId, number> = {
    rifle: 4,
    crossbow: 1,
    blowgun: 6,
    rod: 1,
  };
  private ammo = 4;
  private maxAmmo = 4;
  private isReloading = false;
  private reloadTimer = 0;
  private boltTimer = 0;
  private recoilPitch = 0;
  private recoilKickZ = 0;
  private muzzleFlashTimer = 0;
  private fishingTipWorld = new THREE.Vector3();
  private isPrimaryDown = false;
  private rodCastAnim = 0;
  private rodReelAnim = 0;

  // Wind & Call
  private windSpeedMps = 2.4;
  private windAngleDeg = 42;
  private callCooldown = 0;
  private lastCallPos: THREE.Vector3 | null = null;
  private lastCallRingTimer = 0;

  // Wildlife & FX
  private animals: ActiveAnimal[] = [];
  private poachers: ActivePoacher[] = [];
  private poacherSquads: PoacherSquad[] = [];
  private creditDrops: ActiveCreditDrop[] = [];
  private tracers: BulletTracer[] = [];
  private projectiles: ActiveProjectile[] = [];
  private stuckWorldProjectiles: THREE.Group[] = [];
  private dustBursts: DustBurst[] = [];
  private tracks: TrackSign[] = [];
  private animalSeq = 0;
  private poacherSeq = 0;
  private poacherSquadSeq = 0;
  private lootSeq = 0;
  private rangeMeters: number | null = null;
  private hoveredSpecies: string | null = null;
  private rangeScanTimer = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private isDragging = false;
  private dragMovedPx = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hudEmitAccum = 0;

  // Multiplayer state
  private mpClient: MultiplayerClient;
  private mpStatus: MultiplayerSnapshot['status'] = 'offline';
  private mpError: string | null = null;
  private mpRoomCode: string | null = null;
  private mpSelfId: string | null = null;
  private mpPlayerName = 'Hunter';
  private mpPlayers = new Map<string, RemotePlayerState>();
  private mpChat: ChatEntry[] = [];
  private remoteHunters = new Map<string, RemoteHunterVisual>();
  private mpStateSendAccum = 0;
  private mpLastMoving = false;
  private mpLastSprinting = false;

  // Bound handlers
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handlePointerLockChangeBound: () => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handleWheelBound: (e: WheelEvent) => void;
  private handleContextMenuBound: (e: MouseEvent) => void;
  private handleBlurBound: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    onTrophyAdded: (records: TrophyRecord[]) => void,
    onMountsChanged: (mounts: MountedSlot[]) => void,
    onPlaqueInteract: (slotIndex: number) => void,
    onShopInteract: () => void,
    onNpcInteract: (dialogue: NpcDialogueData) => void,
    onMultiplayerUpdate?: (mp: MultiplayerSnapshot) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onTrophyAdded = onTrophyAdded;
    this.onMountsChanged = onMountsChanged;
    this.onPlaqueInteract = onPlaqueInteract;
    this.onShopInteract = onShopInteract;
    this.onNpcInteract = onNpcInteract;
    this.onMultiplayerUpdate = onMultiplayerUpdate;

    try {
      const savedName = localStorage.getItem('timberline_hunter_name_v1');
      if (savedName && savedName.trim()) {
        this.mpPlayerName = savedName.trim().slice(0, 20);
      }
    } catch {
      // ignore
    }

    this.mpClient = new MultiplayerClient(
      (msg) => this.handleServerMessage(msg),
      (status, error) => {
        this.mpStatus = status;
        this.mpError = error ?? null;
        if (status === 'offline' && this.mpRoomCode) {
          this.clearMultiplayerState();
          this.clearAllWildlife();
          this.populateWildlife();
        }
        this.emitMultiplayer();
        this.emitHud(true);
      },
    );

    try {
      this.highScore = Number(localStorage.getItem(HIGH_SCORE_KEY) || '0') || 0;
      const savedTrophies = localStorage.getItem(TROPHIES_KEY);
      if (savedTrophies) {
        this.trophies = JSON.parse(savedTrophies) as TrophyRecord[];
      }
      const savedMounts = localStorage.getItem(MOUNTED_KEY);
      if (savedMounts) {
        this.mountedTrophies = JSON.parse(savedMounts) as MountedSlot[];
      }
      const savedCredits = localStorage.getItem(CREDITS_KEY);
      if (savedCredits !== null) {
        const parsedCredits = Number(savedCredits);
        if (Number.isFinite(parsedCredits) && parsedCredits >= 0) {
          this.credits = parsedCredits;
        }
      }
      const savedUpgrades = localStorage.getItem(UPGRADES_KEY);
      if (savedUpgrades) {
        this.upgrades = JSON.parse(savedUpgrades) as UpgradeId[];
      }
      const savedBag = localStorage.getItem(BAG_KEY);
      if (savedBag) {
        this.bag = JSON.parse(savedBag) as BagItem[];
      }
      const savedBandages = localStorage.getItem(BANDAGES_KEY);
      if (savedBandages !== null) {
        const parsedBandages = Math.floor(Number(savedBandages));
        if (Number.isFinite(parsedBandages) && parsedBandages >= 0) {
          this.bandages = parsedBandages;
        }
      }
    } catch {
      // ignore storage errors
    }

    this.hp = this.getEffectiveMaxHp();
    this.maxAmmo = this.getEffectiveMaxAmmo(this.weapon);
    this.ammo = this.maxAmmo;
    this.weaponAmmo.rifle = this.getEffectiveMaxAmmo('rifle');

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio RoomEnvironment reflection for metallic blued steel, brass, and optical glass
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || window.innerWidth) /
        (container.clientHeight || window.innerHeight),
      0.08,
      820,
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Terrain & Environment
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    setActiveMapId(this.mapId);
    this.terrainMesh = createTerrainMesh(maxAniso, this.mapId);
    this.terrainMesh.userData.surfaceKind = 'earth';
    this.scene.add(this.terrainMesh);

    this.bulletHoles = createBulletHoleManager(this.scene);

    this.env = buildEnvironment(
      this.scene,
      this.renderer,
      this.isSoftwareGl,
      this.timeOfDay,
      this.mapId,
    );

    this.lodge = buildLodge(this.isSoftwareGl);
    this.lodge.syncMounts(this.mountedTrophies);
    this.scene.add(this.lodge.group);

    // Weapon Viewmodels attached to camera
    this.rifle = createHuntingRifle(this.isSoftwareGl);
    this.rifle.group.position.set(0.21, -0.21, -0.44);
    this.camera.add(this.rifle.group);

    this.crossbow = createCrossbow();
    this.crossbow.group.position.set(0.21, -0.22, -0.4);
    this.crossbow.group.visible = false;
    this.camera.add(this.crossbow.group);

    this.blowgun = createBlowgun();
    this.blowgun.group.position.set(0.16, -0.17, -0.34);
    this.blowgun.group.visible = false;
    this.camera.add(this.blowgun.group);

    this.fishingRod = createFishingRod();
    this.fishingRod.group.position.set(0.22, -0.22, -0.34);
    this.fishingRod.group.rotation.set(0.18, 0.04, 0);
    this.fishingRod.group.visible = false;
    this.camera.add(this.fishingRod.group);

    // Creek Fish & Bobber Manager
    this.fishing = new FishingManager(this.scene, this.sound);

    // Third-Person Hunter Model
    this.hunter = createHunterModel(this.isSoftwareGl);
    this.scene.add(this.hunter.root);

    // Position player on scenic overlook
    this.resetPlayerPosition();

    // Spawn wildlife herd
    this.populateWildlife();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handlePointerLockChangeBound = this.onPointerLockChange.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handleWheelBound = this.onWheel.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.handleBlurBound = () => {
      this.keys = {};
      this.isDragging = false;
      this.isPrimaryDown = false;
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('pointerlockchange', this.handlePointerLockChangeBound);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('wheel', this.handleWheelBound, { passive: true });
    dom.addEventListener('contextmenu', this.handleContextMenuBound);

    this.onTrophyAdded(this.trophies);
    this.onMountsChanged(this.mountedTrophies);
    this.emitHud(true);

    this.clock.start();
    this.startLoop();
  }

  public getTrophies(): TrophyRecord[] {
    return this.trophies;
  }

  public clearTrophies(): void {
    this.trophies = [];
    this.mountedTrophies = [];
    this.highScore = 0;
    try {
      localStorage.removeItem(TROPHIES_KEY);
      localStorage.removeItem(HIGH_SCORE_KEY);
      localStorage.removeItem(MOUNTED_KEY);
    } catch {
      // ignore
    }
    this.lodge.syncMounts([]);
    this.onTrophyAdded([]);
    this.onMountsChanged([]);
    this.emitHud(true);
  }

  public getSaveSlots(): SaveSlotEntry[] {
    let rawSlots: (SaveFilePayload | null)[] = Array.from(
      { length: MAX_SAVE_SLOTS },
      () => null,
    );
    try {
      const saved = localStorage.getItem(SAVE_SLOTS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          rawSlots = Array.from({ length: MAX_SAVE_SLOTS }, (_, idx) =>
            this.sanitizeSavePayload(parsed[idx]),
          );
        }
      }
    } catch {
      // ignore malformed storage
    }
    return rawSlots.map((data, slotIndex) => ({ slotIndex, data }));
  }

  private writeSaveSlots(slots: (SaveFilePayload | null)[]): void {
    try {
      localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(slots));
    } catch {
      // ignore storage quota errors
    }
  }

  private createSavePayload(customName?: string): SaveFilePayload {
    const trimmed = customName?.trim();
    const location: SaveLocation =
      this.phase === 'home'
        ? 'lodge'
        : this.phase === 'title'
          ? 'title'
          : 'field';
    const currentWeaponAmmo: Record<WeaponId, number> = {
      ...this.weaponAmmo,
      [this.weapon]: this.ammo,
    };
    const px =
      location === 'title' ? PLAYER_OVERLOOK.x : this.playerPos.x;
    const pz =
      location === 'title' ? PLAYER_OVERLOOK.z : this.playerPos.z;
    const py =
      location === 'title' ? groundHeightAt(px, pz) : this.playerPos.y;

    return {
      version: 1,
      name:
        trimmed && trimmed.length > 0
          ? trimmed.slice(0, 48)
          : location === 'lodge'
            ? 'Timberline Lodge Save'
            : location === 'field'
              ? 'Valley Expedition Save'
              : 'Hunter Career Save',
      savedAt: Date.now(),
      location,
      mode: this.mode,
      mapId: this.mapId,
      timeOfDay: this.timeOfDay,
      score: this.score,
      highScore: this.highScore,
      credits: this.credits,
      upgrades: [...this.upgrades],
      bag: this.bag.map((item) => ({ ...item })),
      trophies: this.trophies.map((t) => ({ ...t })),
      mountedTrophies: this.mountedTrophies.map((m) => ({ ...m })),
      harvests: this.harvests,
      fishCaught: this.fishing.getFishCaught(),
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      timeRemaining: this.timeRemaining,
      scentMaskRemaining: this.scentMaskRemaining,
      matchAmmoRemaining: this.matchAmmoRemaining,
      hp: Math.max(0, Math.round(this.hp)),
      bandages: this.bandages,
      weapon: this.weapon,
      weaponAmmo: currentWeaponAmmo,
      windSpeedMps: this.windSpeedMps,
      windAngleDeg: this.windAngleDeg,
      player: {
        x: Number(px.toFixed(3)),
        y: Number(py.toFixed(3)),
        z: Number(pz.toFixed(3)),
        yaw: Number(this.yaw.toFixed(4)),
        pitch: Number(this.pitch.toFixed(4)),
        isCrouching: this.isCrouching,
      },
    };
  }

  private sanitizeSavePayload(raw: unknown): SaveFilePayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Record<string, unknown>;
    if (obj.version !== 1) return null;

    const validUpgrades = new Set(UPGRADE_CATALOG.map((u) => u.id));
    const upgrades = Array.isArray(obj.upgrades)
      ? Array.from(
          new Set(
            obj.upgrades.filter(
              (u): u is UpgradeId =>
                typeof u === 'string' && validUpgrades.has(u as UpgradeId),
            ),
          ),
        )
      : [];

    const bag: BagItem[] = Array.isArray(obj.bag)
      ? obj.bag
          .filter(
            (b): b is BagItem =>
              Boolean(b) &&
              typeof b === 'object' &&
              typeof (b as BagItem).id === 'string' &&
              typeof (b as BagItem).name === 'string' &&
              ((b as BagItem).kind === 'game' ||
                (b as BagItem).kind === 'fish') &&
              typeof (b as BagItem).sellPrice === 'number',
          )
          .slice(0, 40)
      : [];

    const trophies: TrophyRecord[] = Array.isArray(obj.trophies)
      ? obj.trophies
          .filter(
            (t): t is TrophyRecord =>
              Boolean(t) &&
              typeof t === 'object' &&
              typeof (t as TrophyRecord).id === 'string' &&
              typeof (t as TrophyRecord).species === 'string' &&
              typeof (t as TrophyRecord).score === 'number',
          )
          .slice(0, 30)
      : [];

    const mountedTrophies: MountedSlot[] = Array.isArray(obj.mountedTrophies)
      ? obj.mountedTrophies
          .filter(
            (m): m is MountedSlot =>
              Boolean(m) &&
              typeof m === 'object' &&
              typeof (m as MountedSlot).slotIndex === 'number' &&
              typeof (m as MountedSlot).trophyId === 'string',
          )
          .slice(0, 8)
      : [];

    const mode: GameMode =
      obj.mode === 'freehunt' ? 'freehunt' : 'expedition';
    const timeOfDay: TimeOfDay =
      obj.timeOfDay === 'midday' || obj.timeOfDay === 'dusk'
        ? obj.timeOfDay
        : 'dawn';
    const location: SaveLocation =
      obj.location === 'lodge' || obj.location === 'title'
        ? obj.location
        : 'field';
    const weapon: WeaponId =
      obj.weapon === 'crossbow' ||
      obj.weapon === 'blowgun' ||
      obj.weapon === 'rod'
        ? obj.weapon
        : 'rifle';

    const rawAmmo =
      obj.weaponAmmo && typeof obj.weaponAmmo === 'object'
        ? (obj.weaponAmmo as Record<string, unknown>)
        : {};
    const weaponAmmo: Record<WeaponId, number> = {
      rifle: Math.max(
        0,
        Math.min(6, Number(rawAmmo.rifle) || (upgrades.includes('rifle_mag') ? 6 : 4)),
      ),
      crossbow: Math.max(0, Math.min(1, Number(rawAmmo.crossbow) || 1)),
      blowgun: Math.max(0, Math.min(6, Number(rawAmmo.blowgun) || 6)),
      rod: 1,
    };

    const rawPlayer =
      obj.player && typeof obj.player === 'object'
        ? (obj.player as Record<string, unknown>)
        : {};
    const px = Number(rawPlayer.x);
    const py = Number(rawPlayer.y);
    const pz = Number(rawPlayer.z);
    const pyaw = Number(rawPlayer.yaw);
    const ppitch = Number(rawPlayer.pitch);

    return {
      version: 1,
      name:
        typeof obj.name === 'string' && obj.name.trim().length > 0
          ? obj.name.trim().slice(0, 48)
          : 'Timberline Save',
      savedAt: Number(obj.savedAt) || Date.now(),
      location,
      mode,
      mapId:
        typeof obj.mapId === 'string' && VALID_MAP_IDS.has(obj.mapId as MapId)
          ? (obj.mapId as MapId)
          : 'timberline',
      timeOfDay,
      score: Math.max(0, Math.floor(Number(obj.score) || 0)),
      highScore: Math.max(0, Math.floor(Number(obj.highScore) || 0)),
      credits: Math.max(0, Math.floor(Number(obj.credits) || 0)),
      upgrades,
      bag,
      trophies,
      mountedTrophies,
      harvests: Math.max(0, Math.floor(Number(obj.harvests) || 0)),
      fishCaught: Math.max(0, Math.floor(Number(obj.fishCaught) || 0)),
      shotsFired: Math.max(0, Math.floor(Number(obj.shotsFired) || 0)),
      shotsHit: Math.max(0, Math.floor(Number(obj.shotsHit) || 0)),
      timeRemaining: Math.max(
        0,
        Math.min(EXPEDITION_DURATION, Number(obj.timeRemaining) || EXPEDITION_DURATION),
      ),
      scentMaskRemaining: Math.max(0, Number(obj.scentMaskRemaining) || 0),
      matchAmmoRemaining: Math.max(0, Number(obj.matchAmmoRemaining) || 0),
      hp:
        obj.hp !== undefined && Number.isFinite(Number(obj.hp))
          ? Math.max(0, Math.round(Number(obj.hp)))
          : undefined,
      bandages:
        obj.bandages !== undefined && Number.isFinite(Number(obj.bandages))
          ? Math.max(0, Math.floor(Number(obj.bandages)))
          : undefined,
      weapon,
      weaponAmmo,
      windSpeedMps: Math.max(
        0.5,
        Math.min(8, Number(obj.windSpeedMps) || 2.4),
      ),
      windAngleDeg: ((Number(obj.windAngleDeg) || 42) % 360 + 360) % 360,
      player: {
        x: Number.isFinite(px) ? px : PLAYER_OVERLOOK.x,
        y: Number.isFinite(py) ? py : groundHeightAt(PLAYER_OVERLOOK.x, PLAYER_OVERLOOK.z),
        z: Number.isFinite(pz) ? pz : PLAYER_OVERLOOK.z,
        yaw: Number.isFinite(pyaw) ? pyaw : 1.12,
        pitch: Number.isFinite(ppitch) ? Math.max(-1.2, Math.min(1.2, ppitch)) : -0.04,
        isCrouching: Boolean(rawPlayer.isCrouching),
      },
    };
  }

  public saveToSlot(slotIndex: number, customName?: string): SaveSlotEntry[] {
    const slots = this.getSaveSlots().map((s) => s.data);
    if (slotIndex < 0 || slotIndex >= MAX_SAVE_SLOTS) {
      return this.getSaveSlots();
    }
    const defaultLabel = `Slot ${slotIndex + 1} · ${
      this.phase === 'home'
        ? 'Lodge'
        : this.phase === 'title'
          ? 'Camp Career'
          : 'Valley'
    }`;
    const payload = this.createSavePayload(customName?.trim() || defaultLabel);
    slots[slotIndex] = payload;
    this.writeSaveSlots(slots);
    this.sound.playPurchaseChime();
    return this.getSaveSlots();
  }

  public deleteSaveSlot(slotIndex: number): SaveSlotEntry[] {
    const slots = this.getSaveSlots().map((s) => s.data);
    if (slotIndex >= 0 && slotIndex < MAX_SAVE_SLOTS) {
      slots[slotIndex] = null;
      this.writeSaveSlots(slots);
    }
    return this.getSaveSlots();
  }

  public exportCurrentSaveJson(customName?: string): string {
    return JSON.stringify(this.createSavePayload(customName), null, 2);
  }

  public exportSlotJson(slotIndex: number): string | null {
    const slot = this.getSaveSlots()[slotIndex];
    if (!slot?.data) return null;
    return JSON.stringify(slot.data, null, 2);
  }

  public loadFromSlot(
    slotIndex: number,
  ): { ok: true; message: string } | { ok: false; error: string } {
    const slot = this.getSaveSlots()[slotIndex];
    if (!slot?.data) {
      return { ok: false, error: `Save slot ${slotIndex + 1} is empty.` };
    }
    return this.applySavePayload(slot.data);
  }

  public importSaveJson(
    jsonText: string,
  ): { ok: true; message: string } | { ok: false; error: string } {
    try {
      const parsed = JSON.parse(jsonText);
      const clean = this.sanitizeSavePayload(parsed);
      if (!clean) {
        return {
          ok: false,
          error: 'Invalid savefile format. Please select a Timberline .json save.',
        };
      }
      return this.applySavePayload(clean);
    } catch {
      return {
        ok: false,
        error: 'Could not read JSON savefile. The file may be corrupted.',
      };
    }
  }

  private applySavePayload(
    save: SaveFilePayload,
  ): { ok: true; message: string } {
    this.sound.ensureUnlocked();
    this.fishing.resetSession();
    this.fishing.setFishCaught(save.fishCaught);
    this.bulletHoles.clearWorldHoles();
    this.clearProjectiles();

    this.mode = save.mode;
    this.timeOfDay = save.timeOfDay;
    const targetMap = save.mapId && VALID_MAP_IDS.has(save.mapId) ? save.mapId : 'timberline';
    if (targetMap !== this.mapId) {
      this.rebuildWorldForMap(targetMap, false);
    } else {
      this.env.applyTimeOfDay(this.timeOfDay);
    }

    this.highScore = Math.max(save.highScore, save.score);
    this.score = save.score;
    this.credits = save.credits;
    this.upgrades = [...save.upgrades];
    this.bag = save.bag.map((item) => ({ ...item }));
    this.trophies = save.trophies.map((t) => ({ ...t }));
    this.mountedTrophies = save.mountedTrophies.map((m) => ({ ...m }));
    this.harvests = save.harvests;
    this.shotsFired = save.shotsFired;
    this.shotsHit = save.shotsHit;
    this.timeRemaining = save.timeRemaining;
    this.scentMaskRemaining = save.scentMaskRemaining;
    this.matchAmmoRemaining = save.matchAmmoRemaining;
    this.bandages =
      typeof save.bandages === 'number' && Number.isFinite(save.bandages)
        ? Math.max(0, Math.floor(save.bandages))
        : 1;
    const restoredMaxHp = this.getEffectiveMaxHp();
    this.hp =
      typeof save.hp === 'number' && Number.isFinite(save.hp)
        ? Math.max(1, Math.min(restoredMaxHp, Math.round(save.hp)))
        : restoredMaxHp;
    this.damageFlash = 0;
    this.isKnockedOut = false;

    this.weapon = save.weapon;
    this.weaponAmmo = {
      rifle: Math.min(save.weaponAmmo.rifle, this.getEffectiveMaxAmmo('rifle')),
      crossbow: Math.min(save.weaponAmmo.crossbow, this.getEffectiveMaxAmmo('crossbow')),
      blowgun: Math.min(save.weaponAmmo.blowgun, this.getEffectiveMaxAmmo('blowgun')),
      rod: 1,
    };
    this.maxAmmo = this.getEffectiveMaxAmmo(this.weapon);
    this.ammo = Math.min(this.weaponAmmo[this.weapon], this.maxAmmo);
    this.isReloading = false;
    this.reloadTimer = 0;
    this.boltTimer = 0;
    this.isScoped = false;
    this.isPrimaryDown = false;
    this.stamina = 1;
    this.breathMeter = 1;
    this.callCooldown = 0;
    this.lastHit = null;
    this.windSpeedMps = save.windSpeedMps;
    this.windAngleDeg = save.windAngleDeg;

    try {
      localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
    } catch {
      // ignore
    }
    this.persistTrophies();
    this.persistMounts();
    this.persistEconomy();
    this.lodge.syncMounts(this.mountedTrophies);
    this.onTrophyAdded([...this.trophies]);
    this.onMountsChanged([...this.mountedTrophies]);

    if (save.location === 'lodge') {
      this.enterHomeMode();
      this.playerPos.set(
        Math.max(-6, Math.min(6, save.player.x)),
        0,
        Math.max(-5, Math.min(5, save.player.z)),
      );
      this.yaw = save.player.yaw;
      this.pitch = save.player.pitch;
      this.isCrouching = save.player.isCrouching;
      this.emitHud(true);
    } else if (save.location === 'field') {
      this.restoreOutdoorWorld();
      this.clearAllWildlife();
      this.populateWildlife();
      this.phase = 'playing';

      const inBounds =
        Math.hypot(save.player.x, save.player.z) < PLAYABLE_RADIUS - 2;
      const savedBridgeY = this.env.bridges.getDeckHeightAt(
        save.player.x,
        save.player.z,
      );
      const savedGroundY = groundHeightAt(save.player.x, save.player.z);
      if (
        inBounds &&
        (savedBridgeY !== null || savedGroundY >= WATER_LEVEL + 0.06)
      ) {
        const floorY = savedBridgeY !== null ? savedBridgeY : savedGroundY;
        this.playerPos.set(
          save.player.x,
          Math.max(floorY, save.player.y),
          save.player.z,
        );
        this.yaw = save.player.yaw;
        this.pitch = save.player.pitch;
      } else {
        this.resetPlayerPosition();
      }
      this.velocityY = 0;
      this.isGrounded = true;
      this.isCrouching = save.player.isCrouching;
      this.requestPointerLockSafe();
      this.emitHud(true);
    } else {
      this.returnToTitle();
    }

    this.sound.playHarvestChime();
    return { ok: true, message: `Loaded "${save.name}".` };
  }

  public enterHomeMode(): void {
    this.sound.ensureUnlocked();
    this.phase = 'home';
    this.isScoped = false;
    this.isCrouching = false;
    this.isReloading = false;
    this.aimedPlaqueIndex = null;
    this.lodge.setAimedPlaque(null);
    this.keys = {};
    this.isPrimaryDown = false;
    this.fishing.cancelCast(true);
    this.fishing.setWorldVisible(false);

    this.env.setOutdoorVisible(false);
    this.terrainMesh.visible = false;
    this.bulletHoles.setWorldVisible(false);
    for (const stuck of this.stuckWorldProjectiles) {
      stuck.visible = false;
    }
    for (const a of this.animals) {
      a.rig.root.visible = false;
    }
    for (const tr of this.tracks) {
      tr.mesh.visible = false;
    }
    for (const p of this.poachers) {
      p.rig.root.visible = false;
    }
    for (const d of this.creditDrops) {
      d.group.visible = false;
    }

    this.lodge.syncMounts(this.mountedTrophies);
    this.lodge.group.visible = true;

    this.playerPos.set(0, 0, 3.6);
    this.velocityY = 0;
    this.isGrounded = true;
    this.yaw = 0;
    this.pitch = 0.03;
    this.eyeHeight = 1.72;
    this.camera.fov = 68;
    this.camera.updateProjectionMatrix();

    this.requestPointerLockSafe();
    this.emitHud(true);
  }

  public mountTrophyOnSlot(slotIndex: number, trophy: TrophyRecord): void {
    const filtered = this.mountedTrophies.filter(
      (m) => m.slotIndex !== slotIndex && m.trophyId !== trophy.id,
    );
    const nextSlot: MountedSlot = {
      slotIndex,
      trophyId: trophy.id,
      species: trophy.species,
      speciesName: trophy.speciesName,
      grade: trophy.grade,
      trophyFactor:
        trophy.trophyFactor ??
        (trophy.grade === 'Diamond'
          ? 1.18
          : trophy.grade === 'Gold'
            ? 1.1
            : trophy.grade === 'Silver'
              ? 1.03
              : 0.97),
      distanceMeters: trophy.distanceMeters,
      score: trophy.score,
    };
    this.mountedTrophies = [...filtered, nextSlot];
    this.persistMounts();
    this.lodge.syncMounts(this.mountedTrophies);
    this.onMountsChanged([...this.mountedTrophies]);
    this.sound.playHarvestChime();
    this.emitHud(true);
  }

  public dismountSlot(slotIndex: number): void {
    this.mountedTrophies = this.mountedTrophies.filter(
      (m) => m.slotIndex !== slotIndex,
    );
    this.persistMounts();
    this.lodge.syncMounts(this.mountedTrophies);
    this.onMountsChanged([...this.mountedTrophies]);
    this.emitHud(true);
  }

  private persistMounts(): void {
    try {
      localStorage.setItem(MOUNTED_KEY, JSON.stringify(this.mountedTrophies));
    } catch {
      // ignore
    }
  }

  private restoreOutdoorWorld(): void {
    this.lodge.group.visible = false;
    this.terrainMesh.visible = true;
    this.bulletHoles.setWorldVisible(true);
    this.fishing.setWorldVisible(true);
    this.env.setOutdoorVisible(true);
    for (const stuck of this.stuckWorldProjectiles) {
      stuck.visible = true;
    }
    for (const a of this.animals) {
      a.rig.root.visible = true;
    }
    for (const tr of this.tracks) {
      tr.mesh.visible = true;
    }
    for (const p of this.poachers) {
      p.rig.root.visible = p.alive || p.despawnTimer > 0;
    }
    for (const d of this.creditDrops) {
      d.group.visible = true;
    }
  }

  public startNewHunt(mode: GameMode, lockPointer = true): void {
    this.sound.ensureUnlocked();
    this.restoreOutdoorWorld();
    this.bulletHoles.clearWorldHoles();
    this.clearProjectiles();
    this.fishing.resetSession();
    this.isPrimaryDown = false;
    this.mode = mode;
    this.phase = 'playing';
    this.score = 0;
    this.harvests = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.timeRemaining = EXPEDITION_DURATION;
    this.weaponAmmo = {
      rifle: this.getEffectiveMaxAmmo('rifle'),
      crossbow: this.getEffectiveMaxAmmo('crossbow'),
      blowgun: this.getEffectiveMaxAmmo('blowgun'),
      rod: 1,
    };
    this.ammo = this.weaponAmmo[this.weapon];
    this.maxAmmo = this.getEffectiveMaxAmmo(this.weapon);
    this.isReloading = false;
    this.reloadTimer = 0;
    this.boltTimer = 0;
    this.isScoped = false;
    this.isCrouching = false;
    this.stamina = 1;
    this.breathMeter = 1;
    this.callCooldown = 0;
    this.lastHit = null;
    this.hp = this.getEffectiveMaxHp();
    this.damageFlash = 0;
    this.isKnockedOut = false;
    this.knockoutReason = null;
    this.windSpeedMps = Number((1.2 + Math.random() * 3.6).toFixed(1));
    this.windAngleDeg = Math.floor(Math.random() * 360);

    this.resetPlayerPosition();
    if (!this.isMultiplayerActive()) {
      this.clearAllWildlife();
      this.populateWildlife();
    } else {
      this.sendMultiplayerPlayerState(true);
    }

    if (lockPointer) {
      this.requestPointerLockSafe();
    }
    this.emitHud(true);
  }

  public resumeGame(): void {
    this.sound.ensureUnlocked();
    this.phase = 'playing';
    this.requestPointerLockSafe();
    this.emitHud(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.isScoped = false;
    this.isPrimaryDown = false;
    this.keys = {};
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.fishing.cancelCast(true);
    this.restoreOutdoorWorld();
    this.phase = 'title';
    this.isScoped = false;
    this.isPrimaryDown = false;
    this.velocityY = 0;
    this.isGrounded = true;
    this.keys = {};
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.emitHud(true);
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    this.env.applyTimeOfDay(tod);
    if (this.isMultiplayerActive()) {
      this.mpClient.send({ type: 'room:tod', timeOfDay: tod });
    }
    this.emitHud(true);
  }

  public setMap(mapId: MapId): void {
    if (!VALID_MAP_IDS.has(mapId)) return;
    if (mapId === this.mapId) return;
    if (this.isMultiplayerActive()) {
      this.mpClient.send({ type: 'room:map', mapId });
      return;
    }
    this.rebuildWorldForMap(mapId, true);
    this.emitHud(true);
  }

  private rebuildWorldForMap(mapId: MapId, resetPlayerAndWildlife: boolean): void {
    this.mapId = mapId;
    setActiveMapId(mapId);

    this.bulletHoles.clearWorldHoles();
    this.clearProjectiles();
    this.fishing.resetSession();

    // Dispose and rebuild terrain mesh
    this.scene.remove(this.terrainMesh);
    this.terrainMesh.geometry.dispose();
    const oldMat = this.terrainMesh.material as THREE.MeshStandardMaterial;
    oldMat.map?.dispose();
    oldMat.roughnessMap?.dispose();
    oldMat.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.terrainMesh = createTerrainMesh(maxAniso, mapId);
    this.terrainMesh.userData.surfaceKind = 'earth';
    this.scene.add(this.terrainMesh);

    // Dispose and rebuild biome environment (trees, rocks, water, sky, bridges, outpost)
    const wasOutdoorVisible = this.phase !== 'home';
    this.env.dispose();
    this.env = buildEnvironment(
      this.scene,
      this.renderer,
      this.isSoftwareGl,
      this.timeOfDay,
      mapId,
    );
    this.env.setOutdoorVisible(wasOutdoorVisible);

    if (resetPlayerAndWildlife) {
      if (this.phase !== 'home') {
        this.resetPlayerPosition();
        this.isKnockedOut = false;
        this.knockoutReason = null;
        this.damageFlash = 0;
        this.isScoped = false;
        this.isPrimaryDown = false;
        this.keys = {};
        this.wasInSafezone = true;
        this.camera.position.set(
          this.playerPos.x,
          this.playerPos.y + this.eyeHeight,
          this.playerPos.z,
        );
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      }
      if (!this.isMultiplayerActive()) {
        this.clearAllWildlife();
        this.populateWildlife();
      } else {
        this.clearPoachers();
        this.spawnPoachers();
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.sound.setMuted(muted);
    this.emitHud(true);
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sound.ensureUnlocked();
    this.sound.setSfxEnabled(enabled);
    this.emitHud(true);
  }

  public setSfxVolume(volume: number): void {
    this.sound.ensureUnlocked();
    this.sound.setSfxVolume(volume);
    this.emitHud(true);
  }

  public setMusicEnabled(enabled: boolean): void {
    this.sound.ensureUnlocked();
    this.sound.setMusicEnabled(enabled);
    this.emitHud(true);
  }

  public setMusicVolume(volume: number): void {
    this.sound.ensureUnlocked();
    this.sound.setMusicVolume(volume);
    this.emitHud(true);
  }

  public playTestSfx(): void {
    this.sound.ensureUnlocked();
    this.sound.playTestSfx();
  }

  public resetAudioSettings(): void {
    this.sound.ensureUnlocked();
    this.sound.setMuted(false);
    this.sound.setSfxEnabled(true);
    this.sound.setSfxVolume(0.8);
    this.sound.setMusicEnabled(true);
    this.sound.setMusicVolume(0.55);
    this.emitHud(true);
  }

  public toggleScope(): void {
    if (this.phase !== 'playing' || this.isReloading) return;
    if (this.weapon === 'rod') {
      if (this.fishing.isActiveCast()) {
        this.fishing.cancelCast();
        this.emitHud(true);
      }
      return;
    }
    this.isScoped = !this.isScoped;
    this.emitHud(true);
  }

  public toggleCrouch(): void {
    if (this.phase !== 'playing' && this.phase !== 'home') return;
    this.isCrouching = !this.isCrouching;
    this.emitHud(true);
  }

  public toggleThirdPerson(): void {
    if (this.phase !== 'playing' && this.phase !== 'home') return;
    this.isThirdPerson = !this.isThirdPerson;
    this.emitHud(true);
  }

  public triggerJump(): void {
    if (this.phase !== 'playing' && this.phase !== 'home') return;
    if (!this.isGrounded || this.isScoped) return;
    if (this.isCrouching) {
      this.isCrouching = false;
    }
    this.velocityY = this.phase === 'home' ? 4.6 : 5.8;
    this.isGrounded = false;
    this.emitHud(true);
  }

  public triggerElkCall(): void {
    if (this.phase !== 'playing' || this.callCooldown > 0) return;
    this.sound.playElkCall();
    this.callCooldown = 8.0;
    this.lastCallPos = this.playerPos.clone();
    this.lastCallRingTimer = 3.0;

    // Attract calm animals within 95m
    if (this.isMultiplayerActive()) {
      this.mpClient.send({
        type: 'player:call',
        x: this.playerPos.x,
        z: this.playerPos.z,
      });
    } else {
      for (const a of this.animals) {
        if (a.state === 'downed' || a.state === 'fleeing' || a.state === 'chasing') continue;
        const dist = a.pos.distanceTo(this.playerPos);
        if (dist < 95 && dist > 14) {
          a.state = 'attracted';
          a.stateTimer = 9 + Math.random() * 4;
          a.attractTarget = this.playerPos.clone();
        }
      }
    }
    this.emitHud(true);
  }

  private hasUpgrade(id: UpgradeId): boolean {
    return this.upgrades.includes(id);
  }

  private getEffectiveMaxAmmo(w: WeaponId): number {
    if (w === 'rifle' && this.hasUpgrade('rifle_mag')) {
      return 6;
    }
    return WEAPON_SPECS[w].maxAmmo;
  }

  private getEffectiveReloadTime(w: WeaponId): number {
    const base = WEAPON_SPECS[w].reloadTime;
    if (w === 'rifle' && this.hasUpgrade('rifle_mag')) {
      return base * 0.75;
    }
    return base;
  }

  private getEffectiveMaxHp(): number {
    return (
      BASE_MAX_HP +
      (this.hasUpgrade('padded_vest') ? 25 : 0) +
      (this.hasUpgrade('kevlar_parka') ? 50 : 0)
    );
  }

  public useBandage(): boolean {
    if (this.bandages <= 0) return false;
    const maxHp = this.getEffectiveMaxHp();
    if (this.hp >= maxHp) return false;
    this.bandages -= 1;
    this.hp = Math.min(maxHp, this.hp + 20);
    this.persistEconomy();
    this.sound.playHeal();
    this.emitHud(true);
    return true;
  }

  public respawnAtCamp(): void {
    this.isKnockedOut = false;
    this.knockoutReason = null;
    this.damageFlash = 0;
    this.hp = this.getEffectiveMaxHp();
    this.resetPlayerPosition();
    this.velocityY = 0;
    this.isGrounded = true;
    this.isScoped = false;
    this.isPrimaryDown = false;
    this.keys = {};
    for (const a of this.animals) {
      if (a.state === 'chasing') {
        a.state = 'wandering';
        a.stateTimer = 4 + Math.random() * 4;
        a.attackCooldown = 1.5;
      }
    }
    for (const p of this.poachers) {
      p.aimDelay = 0.55;
      p.fireCooldown = 1.0;
    }
    if (this.isMultiplayerActive()) {
      this.sendMultiplayerPlayerState(true);
    }
    this.phase = 'playing';
    this.requestPointerLockSafe();
    this.emitHud(true);
  }

  private applyPlayerDamage(
    amount: number,
    source: 'bear' | 'poacher' = 'bear',
  ): void {
    if (
      this.phase !== 'playing' ||
      this.isKnockedOut ||
      amount <= 0 ||
      isInCampSafezone(this.playerPos.x, this.playerPos.z)
    ) {
      return;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.damageFlash = 1;
    this.recoilPitch += source === 'poacher' ? 0.05 : 0.08;
    if (source === 'bear') {
      this.sound.playBearAttack();
    }
    if (this.hp <= 0) {
      this.isKnockedOut = true;
      this.knockoutReason = source;
      this.isScoped = false;
      this.isPrimaryDown = false;
      this.keys = {};
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    }
    this.emitHud(true);
  }

  private persistEconomy(): void {
    try {
      localStorage.setItem(CREDITS_KEY, String(this.credits));
      localStorage.setItem(UPGRADES_KEY, JSON.stringify(this.upgrades));
      localStorage.setItem(BAG_KEY, JSON.stringify(this.bag));
      localStorage.setItem(BANDAGES_KEY, String(this.bandages));
    } catch {
      // ignore
    }
  }

  private awardCredits(amount: number): void {
    if (amount <= 0) return;
    this.credits += amount;
    this.persistEconomy();
  }

  public buyUpgrade(id: UpgradeId): boolean {
    if (this.hasUpgrade(id)) return false;
    const item = UPGRADE_CATALOG.find((u) => u.id === id);
    if (!item || this.credits < item.price) return false;
    this.credits -= item.price;
    this.upgrades = [...this.upgrades, id];
    if (id === 'rifle_mag') {
      this.weaponAmmo.rifle = 6;
      if (this.weapon === 'rifle') {
        this.maxAmmo = 6;
        this.ammo = 6;
      }
    } else if (id === 'padded_vest') {
      this.hp = Math.min(this.getEffectiveMaxHp(), this.hp + 25);
    } else if (id === 'kevlar_parka') {
      this.hp = Math.min(this.getEffectiveMaxHp(), this.hp + 50);
    }
    this.persistEconomy();
    this.sound.playPurchaseChime();
    this.emitHud(true);
    return true;
  }

  public sellUpgrade(id: UpgradeId): boolean {
    if (!this.hasUpgrade(id)) return false;
    const item = UPGRADE_CATALOG.find((u) => u.id === id);
    if (!item) return false;
    const refund = Math.round(item.price * 0.7);
    this.upgrades = this.upgrades.filter((u) => u !== id);
    if (id === 'rifle_mag') {
      this.weaponAmmo.rifle = Math.min(this.weaponAmmo.rifle, 4);
      if (this.weapon === 'rifle') {
        this.maxAmmo = 4;
        this.ammo = Math.min(this.ammo, 4);
      }
    } else if (id === 'padded_vest' || id === 'kevlar_parka') {
      this.hp = Math.min(this.hp, this.getEffectiveMaxHp());
    }
    this.credits += refund;
    this.persistEconomy();
    this.sound.playPurchaseChime();
    this.emitHud(true);
    return true;
  }

  public sellBagItem(id: string): boolean {
    const idx = this.bag.findIndex((b) => b.id === id);
    if (idx === -1) return false;
    const [sold] = this.bag.splice(idx, 1);
    this.bag = [...this.bag];
    this.credits += sold.sellPrice;
    this.persistEconomy();
    this.sound.playPurchaseChime();
    this.emitHud(true);
    return true;
  }

  public sellAllBagItems(): number {
    if (this.bag.length === 0) return 0;
    const total = this.bag.reduce((sum, item) => sum + item.sellPrice, 0);
    this.bag = [];
    this.credits += total;
    this.persistEconomy();
    this.sound.playPurchaseChime();
    this.emitHud(true);
    return total;
  }

  public buyConsumable(id: ConsumableId): boolean {
    const item = CONSUMABLE_CATALOG.find((c) => c.id === id);
    if (!item || this.credits < item.price) return false;
    if (id === 'trauma_kit' && this.hp >= this.getEffectiveMaxHp()) return false;
    this.credits -= item.price;
    if (id === 'scent_mask') {
      this.scentMaskRemaining = 90;
      this.sound.playPurchaseChime();
    } else if (id === 'match_ammo') {
      this.matchAmmoRemaining = 120;
      this.weaponAmmo = {
        rifle: this.getEffectiveMaxAmmo('rifle'),
        crossbow: this.getEffectiveMaxAmmo('crossbow'),
        blowgun: this.getEffectiveMaxAmmo('blowgun'),
        rod: 1,
      };
      this.ammo = this.weaponAmmo[this.weapon];
      this.maxAmmo = this.getEffectiveMaxAmmo(this.weapon);
      this.isReloading = false;
      this.reloadTimer = 0;
      this.sound.playPurchaseChime();
    } else if (id === 'bandage') {
      this.bandages += 1;
      this.sound.playPurchaseChime();
    } else if (id === 'trauma_kit') {
      this.hp = this.getEffectiveMaxHp();
      this.sound.playHeal();
    }
    this.persistEconomy();
    this.emitHud(true);
    return true;
  }

  public openShopModal(): void {
    if (this.phase === 'playing') {
      this.pauseGame();
    }
    this.sound.playNpcGreet();
    this.onShopInteract();
  }

  public getNpcDialogue(npcId: NpcId): NpcDialogueData {
    if (npcId === 'boone') {
      const bagValue = this.bag.reduce((sum, item) => sum + item.sellPrice, 0);
      return {
        npcId: 'boone',
        name: 'Boone',
        role: 'Timberline Outfitter',
        greeting: 'Morning, hunter. Bring me pelts or creek trout and I will pay top camp dollar.',
        lines: [
          this.bag.length > 0
            ? `Your field pack holds ${this.bag.length} ${this.bag.length === 1 ? 'item' : 'items'} worth $${bagValue.toLocaleString()}—open the shop to sell your haul.`
            : `You currently hold $${this.credits.toLocaleString()} in camp credits (${this.upgrades.length}/${UPGRADE_CATALOG.length} upgrades equipped).`,
          'Tip: Harvested game and landed creek fish go straight into your field pack. Claiming downed game with [F] boosts its sale value!',
        ],
        canOpenShop: true,
      };
    }

    if (npcId === 'maeve') {
      const living = this.animals.filter((a) => a.state !== 'downed');
      let featured = living[0] ?? null;
      const gradeRank: Record<TrophyGrade, number> = {
        Diamond: 4,
        Gold: 3,
        Silver: 2,
        Bronze: 1,
      };
      for (const a of living) {
        if (!featured) {
          featured = a;
          continue;
        }
        const rankDiff = gradeRank[a.grade] - gradeRank[featured.grade];
        if (
          rankDiff > 0 ||
          (rankDiff === 0 && a.pos.distanceTo(this.playerPos) < featured.pos.distanceTo(this.playerPos))
        ) {
          featured = a;
        }
      }

      const lines: string[] = [];
      if (featured) {
        const dx = featured.pos.x - this.playerPos.x;
        const dz = featured.pos.z - this.playerPos.z;
        const dist = Math.round(Math.hypot(dx, dz));
        const bearing = this.compassNameFromDelta(dx, dz);
        lines.push(
          `Spotted through my glass: a ${featured.grade} ${featured.speciesName} roughly ${dist} m ${bearing} of camp.`,
        );
      } else {
        lines.push('The near meadow is quiet right now—wait a moment for fresh herds to filter down from the ridge.');
      }
      lines.push(
        `${living.length} game animals are currently roaming the valley. Cross the three timber bridges to stalk the western bank without getting bogged down.`,
      );

      return {
        npcId: 'maeve',
        name: 'Maeve',
        role: 'Valley Scout',
        greeting: 'Keep low in the brush—there is big game moving along the creek willow.',
        lines,
      };
    }

    // Old Hank — Trail Guide & Weather Watcher
    const windText =
      this.windSpeedMps > 3.2
        ? `Strong crosswind at ${this.windSpeedMps.toFixed(1)} m/s—hold slightly into the breeze for crossbow and long rifle shots.`
        : `Gentle breeze at ${this.windSpeedMps.toFixed(1)} m/s—clean ballistics across the whole clearing.`;

    return {
      npcId: 'hank',
      name: 'Old Hank',
      role: 'Trail Guide & Warden',
      greeting: 'Easy boots on the shale, friend. These ridges carry sound farther than folks reckon.',
      lines: [
        windText,
        'Need different light? Pull up a log by my fire and we can wait for Dawn, Midday, or Dusk before you head down the trail.',
      ],
      canAdvanceTime: true,
    };
  }

  private compassNameFromDelta(dx: number, dz: number): string {
    // North is -Z, East is +X
    const deg = (Math.atan2(dx, -dz) * 180) / Math.PI;
    const norm = ((deg % 360) + 360) % 360;
    const dirs = ['North', 'Northeast', 'East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest'];
    return dirs[Math.round(norm / 45) % 8];
  }

  public interactNearby(): boolean {
    if (this.phase !== 'playing') return false;
    if (this.weapon === 'rod' && this.fishing.getPhase() === 'bite') {
      this.fishing.hookFish();
      this.emitHud(true);
      return true;
    }
    if (this.findNearbyLoot()) {
      this.lootNearbyCredits();
      return true;
    }
    if (this.findNearbyClaimable()) {
      this.claimNearbyTrophy();
      return true;
    }
    const interactable = this.findNearbyInteractable();
    if (!interactable) return false;
    this.pauseGame();
    this.sound.playNpcGreet();
    if (interactable.kind === 'shop') {
      this.onShopInteract();
    } else {
      this.onNpcInteract(this.getNpcDialogue(interactable.id));
    }
    return true;
  }

  public triggerFishingAction(): void {
    if (this.phase !== 'playing' || this.weapon !== 'rod') return;
    this.handleRodPrimaryAction();
  }

  public cancelFishing(): void {
    if (this.phase !== 'playing' || !this.fishing.isActiveCast()) return;
    this.fishing.cancelCast();
    this.emitHud(true);
  }

  public switchWeapon(nextWeapon: WeaponId): void {
    if (this.phase !== 'playing' || this.weapon === nextWeapon) return;
    if (this.weapon === 'rod') {
      this.fishing.cancelCast(true);
    }
    this.weaponAmmo[this.weapon] = this.ammo;
    this.weapon = nextWeapon;
    this.ammo = this.weaponAmmo[nextWeapon];
    this.maxAmmo = this.getEffectiveMaxAmmo(nextWeapon);
    this.isReloading = false;
    this.reloadTimer = 0;
    this.boltTimer = 0;
    this.isScoped = false;
    this.emitHud(true);
  }

  public triggerReload(): void {
    if (this.phase !== 'playing') return;
    if (this.weapon === 'rod') {
      if (this.fishing.isActiveCast()) {
        this.fishing.cancelCast();
        this.emitHud(true);
      }
      return;
    }
    if (this.isReloading || this.ammo >= this.maxAmmo) {
      return;
    }
    this.isReloading = true;
    this.isScoped = false;
    this.reloadTimer = this.getEffectiveReloadTime(this.weapon);
    this.sound.playReload();
    this.emitHud(true);
  }

  public claimNearbyTrophy(): void {
    if (this.phase !== 'playing') return;
    const nearby = this.findNearbyClaimable();
    if (!nearby) return;
    const animal = this.animals.find((a) => a.id === nearby.id);
    if (!animal || animal.claimed) return;

    animal.claimed = true;
    animal.rig.beaconRing.visible = false;
    animal.despawnTimer = 1.2;

    if (this.isMultiplayerActive()) {
      this.mpClient.send({ type: 'animal:claim', animalId: animal.id });
    }

    const bonus = Math.round(animal.basePoints * 0.5);
    this.score += bonus;
    this.awardCredits(Math.max(20, Math.round(bonus * 0.6)));
    this.saveHighScoreIfBeaten();
    this.sound.playHarvestChime();

    // Update latest matching trophy record
    const rec = this.trophies.find((t) => t.id === animal.id);
    if (rec) {
      rec.score += bonus;
      rec.claimedBonus = true;
      this.persistTrophies();
      this.onTrophyAdded([...this.trophies]);
    }

    // Upgrade matching field pack pelt with Prime Cut market bonus (or add if already sold)
    const bagId = `pelt_${animal.id}`;
    const existingBag = this.bag.find((b) => b.id === bagId);
    if (existingBag) {
      existingBag.sellPrice = Math.round(existingBag.sellPrice * 1.45);
      existingBag.detail = `Prime dressed · ${animal.killedZone} · ${animal.killedDist} m`;
      this.bag = [...this.bag];
    } else {
      this.bag = [
        {
          id: `prime_${animal.id}_${++this.bagSeq}`,
          kind: 'game' as const,
          name: `${animal.speciesName} Prime Cut`,
          detail: `Field-dressed · ${animal.killedDist} m`,
          grade: animal.grade,
          sellPrice: Math.max(35, Math.round(bonus * 0.5)),
          timestamp: Date.now(),
        },
        ...this.bag,
      ].slice(0, 40);
    }
    this.persistEconomy();

    this.lastHit = {
      id: ++this.hitCounter,
      speciesName: `${animal.speciesName} Claimed`,
      hitZone: animal.killedZone,
      distanceMeters: animal.killedDist,
      scoreAwarded: bonus,
      grade: animal.grade,
      isKill: true,
    };
    this.hitFeedbackTimer = 3.2;
    this.emitHud(true);
  }

  private requestPointerLockSafe(): void {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be declined in headless/iframe; drag-look fallback handles seamlessly
          });
        }
      }
    } catch {
      // ignore
    }
  }

  private isSafeDrySpawn(x: number, z: number): boolean {
    if (Math.hypot(x, z) > PLAYABLE_RADIUS - 6) return false;
    if (Math.abs(x - creekCenterXAt(z)) < 16) return false;
    if (groundHeightAt(x, z) < WATER_LEVEL + 0.8) return false;

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rx = x + Math.cos(a) * 3.5;
      const rz = z + Math.sin(a) * 3.5;
      if (groundHeightAt(rx, rz) < WATER_LEVEL + 0.4) return false;
    }

    for (const col of this.env.colliders) {
      if (Math.hypot(x - col.x, z - col.z) < col.radius + 1.2) {
        return false;
      }
    }
    return true;
  }

  private resetPlayerPosition(): void {
    let startX = PLAYER_OVERLOOK.x;
    let startZ = PLAYER_OVERLOOK.z;

    if (!this.isSafeDrySpawn(startX, startZ)) {
      outer: for (let r = 2; r <= 65; r += 2.5) {
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2;
          const cx = PLAYER_OVERLOOK.x + Math.cos(ang) * r;
          const cz = PLAYER_OVERLOOK.z + Math.sin(ang) * r;
          if (this.isSafeDrySpawn(cx, cz)) {
            startX = cx;
            startZ = cz;
            break outer;
          }
        }
      }
    }

    const y = groundHeightAt(startX, startZ);
    this.playerPos.set(startX, y, startZ);
    this.velocityY = 0;
    this.isGrounded = true;
    this.yaw = 1.12; // Looking west-northwest across central meadow, bridge & creek
    this.pitch = -0.04;
    this.eyeHeight = 1.72;
  }

  private clearAnimalsOnly(): void {
    for (const a of this.animals) {
      this.scene.remove(a.rig.root);
    }
    this.animals = [];
    for (const t of this.tracks) {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
    }
    this.tracks = [];
  }

  private clearAllWildlife(): void {
    this.clearAnimalsOnly();
    this.clearPoachers();
  }

  private clearPoachers(): void {
    for (const p of this.poachers) {
      this.scene.remove(p.rig.root);
    }
    this.poachers = [];
    this.poacherSquads = [];
    for (const d of this.creditDrops) {
      this.scene.remove(d.group);
    }
    this.creditDrops = [];
  }

  private spawnCreditDrop(pos: THREE.Vector3, amount: number, poacherId: string): void {
    const group = new THREE.Group();
    const dropX = pos.x + (Math.random() - 0.5) * 0.6;
    const dropZ = pos.z + (Math.random() - 0.5) * 0.6;
    const dropY = groundHeightAt(dropX, dropZ);
    group.position.set(dropX, dropY, dropZ);
    group.visible = this.phase !== 'home';

    const pouch = new THREE.Group();
    pouch.position.y = 0.24;

    const bagMat = new THREE.MeshStandardMaterial({
      color: 0x7c5328,
      roughness: 0.78,
      metalness: 0.08,
    });
    const bagMesh = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.18, 0),
      bagMat,
    );
    bagMesh.scale.set(1.05, 0.9, 1.0);
    bagMesh.castShadow = true;
    pouch.add(bagMesh);

    const tieMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x92400e,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.85,
    });
    const coin1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.035, 12),
      tieMat,
    );
    coin1.position.set(0.16, -0.1, 0.08);
    pouch.add(coin1);

    const coin2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.095, 0.035, 12),
      tieMat,
    );
    coin2.position.set(-0.15, -0.09, 0.1);
    pouch.add(coin2);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.08, 0.09, 8),
      tieMat,
    );
    neck.position.y = 0.15;
    pouch.add(neck);

    group.add(pouch);

    const ringGeo = new THREE.RingGeometry(0.45, 0.62, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.08;
    group.add(ring);

    this.scene.add(group);
    this.creditDrops.push({
      id: `loot_${++this.lootSeq}`,
      poacherId,
      amount,
      pos: new THREE.Vector3(dropX, dropY, dropZ),
      group,
      ring,
      pouch,
      age: 0,
    });
  }

  private findNearbyLoot(): { id: string; amount: number; distance: number } | null {
    let best: { id: string; amount: number; distance: number } | null = null;
    for (const d of this.creditDrops) {
      const dist = d.pos.distanceTo(this.playerPos);
      if (dist <= LOOT_INTERACT_RANGE && (!best || dist < best.distance)) {
        best = {
          id: d.id,
          amount: d.amount,
          distance: Math.round(dist * 10) / 10,
        };
      }
    }
    return best;
  }

  public lootNearbyCredits(): boolean {
    const target = this.findNearbyLoot();
    if (!target) return false;
    const idx = this.creditDrops.findIndex((d) => d.id === target.id);
    if (idx === -1) return false;
    const [drop] = this.creditDrops.splice(idx, 1);
    this.scene.remove(drop.group);
    this.awardCredits(drop.amount);
    this.sound.playCoinLoot();
    const linked = this.poachers.find((p) => p.id === drop.poacherId);
    if (linked && !linked.alive) {
      linked.deadLooted = true;
      linked.despawnTimer = Math.min(linked.despawnTimer, 2.5);
    }
    this.emitHud(true);
    return true;
  }

  private findSafePoacherSpot(baseAngle: number, radius: number): THREE.Vector3 {
    for (let attempt = 0; attempt < 28; attempt++) {
      const ang = baseAngle + attempt * 0.22;
      const dist = radius + (attempt % 3) * 9 - 9;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (Math.hypot(x - PLAYER_OVERLOOK.x, z - PLAYER_OVERLOOK.z) < 42) continue;
      if (
        Math.hypot(
          x - this.env.outpost.shopPos.x,
          z - this.env.outpost.shopPos.z,
        ) < 34
      ) {
        continue;
      }
      if (
        this.poacherSquads.some(
          (s) => Math.hypot(x - s.homeCenter.x, z - s.homeCenter.z) < 48,
        )
      ) {
        continue;
      }
      if (this.isSafeDrySpawn(x, z)) {
        return new THREE.Vector3(x, groundHeightAt(x, z), z);
      }
    }
    const fx = Math.cos(baseAngle) * 82;
    const fz = Math.sin(baseAngle) * 82;
    return new THREE.Vector3(fx, Math.max(WATER_LEVEL + 0.5, groundHeightAt(fx, fz)), fz);
  }

  private buildSquadWaypoints(center: THREE.Vector3): THREE.Vector3[] {
    const waypoints: THREE.Vector3[] = [center.clone()];
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const targetAngle = baseAngle + (i * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.5;
      let picked: THREE.Vector3 | null = null;
      for (let attempt = 0; attempt < 12; attempt++) {
        const ang = targetAngle + attempt * 0.28;
        const dist = 16 + Math.random() * 20;
        const wx = center.x + Math.cos(ang) * dist;
        const wz = center.z + Math.sin(ang) * dist;
        if (Math.hypot(wx, wz) > PLAYABLE_RADIUS - 18) continue;
        if (isInCampSafezone(wx, wz, 10)) continue;
        if (this.isSafeDrySpawn(wx, wz)) {
          picked = new THREE.Vector3(wx, groundHeightAt(wx, wz), wz);
          break;
        }
      }
      if (picked) {
        waypoints.push(picked);
      }
    }
    if (waypoints.length < 2) {
      waypoints.push(center.clone());
    }
    return waypoints;
  }

  private getFormationSlotWorld(
    squad: PoacherSquad,
    lateral: number,
    trail: number,
  ): { x: number; z: number } {
    const fx = -Math.sin(squad.heading);
    const fz = -Math.cos(squad.heading);
    const rx = Math.cos(squad.heading);
    const rz = -Math.sin(squad.heading);
    return {
      x: squad.leaderPos.x + rx * lateral - fx * trail,
      z: squad.leaderPos.z + rz * lateral - fz * trail,
    };
  }

  private spawnPoachers(): void {
    const anchors: Array<[number, number]> = [
      [2.3, 74],
      [-0.75, 86],
      [4.2, 118],
    ];
    for (let s = 0; s < Math.min(POACHER_SQUAD_COUNT, anchors.length); s++) {
      const [ang, rad] = anchors[s];
      const center = this.findSafePoacherSpot(ang, rad);
      const waypoints = this.buildSquadWaypoints(center);
      const firstWp = waypoints[1] ?? center;
      const heading =
        waypoints.length > 1
          ? Math.atan2(-(firstWp.x - center.x), -(firstWp.z - center.z))
          : Math.random() * Math.PI * 2;
      const squadId = `squad_${++this.poacherSquadSeq}`;

      const squad: PoacherSquad = {
        id: squadId,
        homeCenter: center.clone(),
        waypoints,
        waypointIdx: waypoints.length > 1 ? 1 : 0,
        leaderPos: center.clone(),
        heading,
        pauseTimer: 0,
        alertTimer: 0,
        alertTarget: null,
      };
      this.poacherSquads.push(squad);

      for (let slot = 0; slot < POACHER_SQUAD_SIZE; slot++) {
        const offset = POACHER_FORMATION_OFFSETS[slot] ?? {
          lateral: (slot % 2 === 0 ? 1 : -1) * 2.4,
          trail: 2.0 + Math.floor(slot / 2) * 1.8,
        };
        const slotWorld = this.getFormationSlotWorld(squad, offset.lateral, offset.trail);
        const sx =
          this.isSafeDrySpawn(slotWorld.x, slotWorld.z) &&
          !isInCampSafezone(slotWorld.x, slotWorld.z, 2.5)
            ? slotWorld.x
            : center.x;
        const sz =
          this.isSafeDrySpawn(slotWorld.x, slotWorld.z) &&
          !isInCampSafezone(slotWorld.x, slotWorld.z, 2.5)
            ? slotWorld.z
            : center.z;
        const pos = new THREE.Vector3(sx, groundHeightAt(sx, sz), sz);

        const id = `poacher_${++this.poacherSeq}`;
        const rig = createPoacherModel(id, this.isSoftwareGl);
        rig.root.position.copy(pos);
        rig.root.rotation.y = heading;
        rig.root.visible = this.phase !== 'home';
        this.scene.add(rig.root);

        this.poachers.push({
          id,
          squadId,
          formationSlot: slot,
          lateralOffset: offset.lateral,
          trailOffset: offset.trail,
          rig,
          pos: pos.clone(),
          homePos: pos.clone(),
          yaw: heading,
          targetYaw: heading,
          hp: POACHER_MAX_HP,
          alive: true,
          fireCooldown: 0.75 + slot * 0.25,
          aimDelay: 0.45 + slot * 0.1,
          walkPhase: slot * 1.15,
          muzzleFlashTimer: 0,
          respawnTimer: 0,
          deathTimer: 0,
          deathSide: 1,
          deathDustSpawned: false,
          deadLooted: false,
          despawnTimer: 0,
        });
      }
    }
  }

  private updatePoachers(delta: number): void {
    // Animate dropped credit pouches
    for (const d of this.creditDrops) {
      d.age += delta;
      d.pouch.position.y = 0.24 + Math.sin(d.age * 3.4) * 0.05;
      d.pouch.rotation.y += delta * 1.4;
      const pulse = 1 + Math.sin(d.age * 4.2) * 0.14;
      d.ring.scale.set(pulse, pulse, 1);
      (d.ring.material as THREE.MeshBasicMaterial).opacity =
        0.48 + Math.sin(d.age * 4.2) * 0.24;
    }

    const inPlay = this.phase === 'playing' && !this.isKnockedOut;
    const playerInSafezone = isInCampSafezone(this.playerPos.x, this.playerPos.z);

    // Build quick lookup of squads and mark squads whose living members spot the player
    const squadMap = new Map<string, PoacherSquad>();
    for (const squad of this.poacherSquads) {
      squadMap.set(squad.id, squad);
      if (squad.alertTimer > 0) {
        squad.alertTimer = Math.max(0, squad.alertTimer - delta);
        if (squad.alertTimer <= 0) {
          squad.alertTarget = null;
        }
      }
    }

    const squadEngaging = new Set<string>();
    const squadAliveCounts = new Map<string, number>();
    for (const p of this.poachers) {
      if (!p.alive) continue;
      squadAliveCounts.set(p.squadId, (squadAliveCounts.get(p.squadId) ?? 0) + 1);
      if (inPlay && !playerInSafezone) {
        const horizDist = Math.hypot(
          this.playerPos.x - p.pos.x,
          this.playerPos.z - p.pos.z,
        );
        if (horizDist <= POACHER_AGGRO_RANGE) {
          squadEngaging.add(p.squadId);
          const sq = squadMap.get(p.squadId);
          if (sq) {
            sq.alertTimer = 7.5;
            sq.alertTarget = this.playerPos.clone();
          }
        }
      }
    }

    // Advance each patrolling squad along its waypoint loop when not alerted/engaging
    const squadPatrolSpeed = 1.45;
    for (const squad of this.poacherSquads) {
      const aliveCount = squadAliveCounts.get(squad.id) ?? 0;
      if (aliveCount === 0) continue;

      if (squadEngaging.has(squad.id) || squad.alertTimer > 0) {
        continue;
      }

      if (squad.pauseTimer > 0) {
        squad.pauseTimer = Math.max(0, squad.pauseTimer - delta);
        continue;
      }

      const target = squad.waypoints[squad.waypointIdx] ?? squad.homeCenter;
      const toX = target.x - squad.leaderPos.x;
      const toZ = target.z - squad.leaderPos.z;
      const dist = Math.hypot(toX, toZ);
      if (dist < 2.2) {
        squad.waypointIdx = (squad.waypointIdx + 1) % squad.waypoints.length;
        squad.pauseTimer = 1.2 + Math.random() * 1.4;
        continue;
      }

      const targetHeading = Math.atan2(-toX, -toZ);
      let hDiff = targetHeading - squad.heading;
      while (hDiff > Math.PI) hDiff -= Math.PI * 2;
      while (hDiff < -Math.PI) hDiff += Math.PI * 2;
      squad.heading += hDiff * Math.min(1, delta * 2.6);

      const step = Math.min(dist, squadPatrolSpeed * delta);
      const nx = squad.leaderPos.x + (toX / dist) * step;
      const nz = squad.leaderPos.z + (toZ / dist) * step;
      const ny = groundHeightAt(nx, nz);
      const frozen = isRiverFrozen(this.mapId);
      if (
        (frozen || ny > WATER_LEVEL + 0.14) &&
        Math.hypot(nx, nz) < PLAYABLE_RADIUS - 14 &&
        !isInCampSafezone(nx, nz, 4.5)
      ) {
        squad.leaderPos.set(nx, frozen ? Math.max(WATER_LEVEL, ny) : ny, nz);
      } else {
        squad.waypointIdx = (squad.waypointIdx + 1) % squad.waypoints.length;
        squad.pauseTimer = 0.8;
      }
    }

    for (const p of this.poachers) {
      const squad = squadMap.get(p.squadId);

      if (!p.alive) {
        (p.rig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;

        // Play collapse/fall death animation on the ground
        p.deathTimer += delta;
        const fallRaw = Math.min(1, p.deathTimer / 0.52);
        const fall = 1 - Math.pow(1 - fallRaw, 3);
        const groundY = groundHeightAt(p.pos.x, p.pos.z);

        p.rig.root.position.set(p.pos.x, groundY + fall * 0.16, p.pos.z);
        p.rig.root.rotation.order = 'YXZ';
        p.rig.root.rotation.y = p.yaw;
        p.rig.root.rotation.x = fall * (Math.PI * 0.48);
        p.rig.root.rotation.z = p.deathSide * fall * 0.22;
        p.rig.leftLeg.rotation.x = -0.35 * fall;
        p.rig.rightLeg.rotation.x = 0.28 * fall;
        p.rig.armsPivot.rotation.x = 0.72 * fall;

        if (!p.deathDustSpawned && p.deathTimer >= 0.42) {
          p.deathDustSpawned = true;
          _v1.set(p.pos.x, groundY + 0.18, p.pos.z);
          this.spawnImpactBurst(_v1, 0x8f826a);
        }

        if (p.despawnTimer > 0) {
          p.despawnTimer = Math.max(0, p.despawnTimer - delta);
          if (p.despawnTimer <= 0) {
            p.rig.root.visible = false;
          }
        }

        p.respawnTimer -= delta;
        if (p.respawnTimer <= 0 && p.deadLooted) {
          const respawnSpot = squad
            ? this.getFormationSlotWorld(squad, p.lateralOffset, p.trailOffset)
            : { x: p.homePos.x, z: p.homePos.z };
          const distFromPlayer = Math.hypot(
            respawnSpot.x - this.playerPos.x,
            respawnSpot.z - this.playerPos.z,
          );
          if (
            distFromPlayer > 48 &&
            !isInCampSafezone(respawnSpot.x, respawnSpot.z, 3.0) &&
            this.isSafeDrySpawn(respawnSpot.x, respawnSpot.z)
          ) {
            p.alive = true;
            p.hp = POACHER_MAX_HP;
            p.pos.set(
              respawnSpot.x,
              groundHeightAt(respawnSpot.x, respawnSpot.z),
              respawnSpot.z,
            );
            p.yaw = squad ? squad.heading : p.yaw;
            p.targetYaw = p.yaw;
            p.rig.root.position.copy(p.pos);
            p.rig.root.rotation.set(0, p.yaw, 0);
            p.rig.leftLeg.rotation.x = 0;
            p.rig.rightLeg.rotation.x = 0;
            p.rig.armsPivot.rotation.x = -0.25;
            p.rig.root.visible = this.phase !== 'home';
            p.aimDelay = 0.5;
            p.fireCooldown = 1.0;
            p.deathTimer = 0;
            p.deathDustSpawned = false;
            p.deadLooted = false;
            p.despawnTimer = 0;
          }
        }
        continue;
      }

      if (p.muzzleFlashTimer > 0) {
        p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - delta);
        const op = p.muzzleFlashTimer > 0 ? 0.92 : 0;
        (p.rig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = op;
        p.rig.muzzleFlash.rotation.z += delta * 35;
      } else {
        (p.rig.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      const dx = this.playerPos.x - p.pos.x;
      const dz = this.playerPos.z - p.pos.z;
      const horizDist = Math.hypot(dx, dz);
      const inRange = inPlay && !playerInSafezone && horizDist <= POACHER_AGGRO_RANGE;
      const squadInFight = squad ? squadEngaging.has(squad.id) : false;

      let moving = false;
      if (inRange) {
        // Aim directly at player (-Z local forward)
        p.targetYaw = Math.atan2(-dx, -dz);
        p.fireCooldown = Math.max(0, p.fireCooldown - delta);
        if (p.aimDelay > 0) {
          p.aimDelay = Math.max(0, p.aimDelay - delta);
        } else if (p.fireCooldown <= 0) {
          p.fireCooldown = POACHER_FIRE_COOLDOWN;
          p.muzzleFlashTimer = 0.08;
          this.sound.playPoacherShot();

          p.rig.root.updateMatrixWorld(true);
          p.rig.muzzlePoint.getWorldPosition(_v1);
          _v2.set(this.playerPos.x, this.playerPos.y + 1.25, this.playerPos.z);
          this.spawnTracer(_v1.clone(), _v2.clone());
          this.applyPlayerDamage(POACHER_DAMAGE, 'poacher');
        }
      } else if (squadInFight && inPlay && !playerInSafezone) {
        // Wingmen back up an engaged squadmate by closing into firing range
        p.aimDelay = 0.4;
        p.targetYaw = Math.atan2(-dx, -dz);
        if (horizDist > POACHER_AGGRO_RANGE - 2.0) {
          const advanceSpeed = 2.05;
          const inv = 1 / Math.max(0.01, horizDist);
          let nx = p.pos.x + dx * inv * advanceSpeed * delta;
          let nz = p.pos.z + dz * inv * advanceSpeed * delta;
          for (const other of this.poachers) {
            if (!other.alive || other.id === p.id) continue;
            const sx = nx - other.pos.x;
            const sz = nz - other.pos.z;
            const sd = Math.hypot(sx, sz);
            if (sd > 0.001 && sd < 1.8) {
              const push = ((1.8 - sd) / 1.8) * delta * 3.0;
              nx += (sx / sd) * push;
              nz += (sz / sd) * push;
            }
          }
          const ny = groundHeightAt(nx, nz);
          const frozen = isRiverFrozen(this.mapId);
          if (
            (frozen || ny > WATER_LEVEL + 0.12) &&
            Math.hypot(nx, nz) < PLAYABLE_RADIUS - 12 &&
            !isInCampSafezone(nx, nz, 2.0)
          ) {
            p.pos.set(nx, frozen ? Math.max(WATER_LEVEL, ny) : ny, nz);
            moving = true;
          }
        }
      } else if (squad && squad.alertTimer > 0 && squad.alertTarget) {
        // Squad alerted by gunfire: hold formation and face the threat together
        p.aimDelay = 0.45;
        p.targetYaw = Math.atan2(
          -(squad.alertTarget.x - p.pos.x),
          -(squad.alertTarget.z - p.pos.z),
        );
      } else if (squad) {
        // Follow squad formation smoothly along patrol route
        p.aimDelay = 0.45;
        const slotWorld = this.getFormationSlotWorld(
          squad,
          p.lateralOffset,
          p.trailOffset,
        );
        const sx = slotWorld.x - p.pos.x;
        const sz = slotWorld.z - p.pos.z;
        const slotDist = Math.hypot(sx, sz);
        if (slotDist > 0.25) {
          const moveSpeed = Math.min(2.35, 1.45 + slotDist * 0.22);
          const step = Math.min(slotDist, moveSpeed * delta);
          let nx = p.pos.x + (sx / slotDist) * step;
          let nz = p.pos.z + (sz / slotDist) * step;

          // Keep clean personal spacing between squad members
          for (const other of this.poachers) {
            if (!other.alive || other.id === p.id) continue;
            const ox = nx - other.pos.x;
            const oz = nz - other.pos.z;
            const od = Math.hypot(ox, oz);
            if (od > 0.001 && od < 1.65) {
              const push = ((1.65 - od) / 1.65) * delta * 2.8;
              nx += (ox / od) * push;
              nz += (oz / od) * push;
            }
          }

          const ny = groundHeightAt(nx, nz);
          const frozen = isRiverFrozen(this.mapId);
          if (
            (frozen || ny > WATER_LEVEL + 0.12) &&
            Math.hypot(nx, nz) < PLAYABLE_RADIUS - 12 &&
            !isInCampSafezone(nx, nz, 2.0)
          ) {
            p.pos.set(nx, frozen ? Math.max(WATER_LEVEL, ny) : ny, nz);
            p.targetYaw =
              slotDist > 1.2 ? Math.atan2(-sx, -sz) : squad.heading;
            moving = true;
          } else {
            p.targetYaw = squad.heading;
          }
        } else {
          p.targetYaw = squad.heading;
        }
      }

      // Smoothly turn yaw
      let diff = p.targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * Math.min(1, delta * (inRange || squadInFight ? 10 : 3.8));

      p.rig.root.position.copy(p.pos);
      p.rig.root.rotation.set(0, p.yaw, 0);

      if (moving) {
        p.walkPhase += delta * 6.5;
        p.rig.leftLeg.rotation.x = Math.sin(p.walkPhase) * 0.42;
        p.rig.rightLeg.rotation.x = -Math.sin(p.walkPhase) * 0.42;
        p.rig.armsPivot.rotation.x = THREE.MathUtils.damp(
          p.rig.armsPivot.rotation.x,
          -0.12,
          6,
          delta,
        );
      } else {
        p.rig.leftLeg.rotation.x = THREE.MathUtils.damp(
          p.rig.leftLeg.rotation.x,
          0,
          8,
          delta,
        );
        p.rig.rightLeg.rotation.x = THREE.MathUtils.damp(
          p.rig.rightLeg.rotation.x,
          0,
          8,
          delta,
        );
        p.rig.armsPivot.rotation.x = THREE.MathUtils.damp(
          p.rig.armsPivot.rotation.x,
          inRange || squadInFight ? 0.02 : -0.25,
          8,
          delta,
        );
      }
    }
  }

  private damagePoacher(
    poacher: ActivePoacher,
    hitZone: HitZone,
    dmg: number,
    _distM: number,
    hitPoint: THREE.Vector3,
  ): void {
    if (!poacher.alive) return;
    this.shotsHit++;
    this.spawnImpactBurst(hitPoint, 0xb91c1c);
    poacher.hp -= dmg;

    // Alert the entire squad so teammates turn and react together
    const squad = this.poacherSquads.find((s) => s.id === poacher.squadId);
    if (squad) {
      squad.alertTimer = 8.5;
      squad.alertTarget = this.playerPos.clone();
    }

    if (poacher.hp <= 0) {
      poacher.alive = false;
      poacher.deathTimer = 0;
      poacher.deathSide = Math.random() > 0.5 ? 1 : -1;
      poacher.deathDustSpawned = false;
      poacher.deadLooted = false;
      poacher.despawnTimer = 90;
      poacher.respawnTimer = 60;
      const dropCredits = hitZone === 'head' ? 95 : 65;
      const pts = hitZone === 'head' ? 220 : 150;
      this.score += pts;
      this.saveHighScoreIfBeaten();
      this.sound.playHitConfirm(true);
      this.spawnCreditDrop(poacher.pos, dropCredits, poacher.id);
    } else {
      poacher.targetYaw = Math.atan2(
        -(this.playerPos.x - poacher.pos.x),
        -(this.playerPos.z - poacher.pos.z),
      );
      this.score += 30;
      this.sound.playHitConfirm(false);
    }
    this.emitHud(true);
  }

  private populateWildlife(): void {
    const roster = MAP_CONFIGS[this.mapId].roster;
    for (const species of roster) {
      this.spawnAnimal(species, true);
    }
    this.clearPoachers();
    this.spawnPoachers();
  }

  private spawnAnimal(species: SpeciesId, initialSpread: boolean): void {
    const meta = SPECIES_META[species];
    const id = `animal_${++this.animalSeq}`;

    // Trophy size distribution
    const roll = Math.random();
    let grade: TrophyGrade = 'Bronze';
    let trophyFactor = 0.94 + Math.random() * 0.08;
    if (roll > 0.9) {
      grade = 'Diamond';
      trophyFactor = 1.15 + Math.random() * 0.08;
    } else if (roll > 0.68) {
      grade = 'Gold';
      trophyFactor = 1.07 + Math.random() * 0.07;
    } else if (roll > 0.35) {
      grade = 'Silver';
      trophyFactor = 1.0 + Math.random() * 0.06;
    }

    // Find clear spot on meadow/ridges away from player & deep water
    let sx = PLAYER_OVERLOOK.x + 28;
    let sz = PLAYER_OVERLOOK.z - 42;
    let sy = Math.max(WATER_LEVEL + 0.6, groundHeightAt(sx, sz));
    for (let attempt = 0; attempt < 90; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const minDist = initialSpread ? 28 : 55;
      const dist = minDist + Math.random() * (PLAYABLE_RADIUS - minDist - 8);
      const candX = Math.cos(ang) * dist;
      const candZ = Math.sin(ang) * dist;
      if (Math.hypot(candX - this.playerPos.x, candZ - this.playerPos.z) < 28) {
        continue;
      }
      if (isInCampSafezone(candX, candZ, 8)) {
        continue;
      }
      if (Math.abs(candX - creekCenterXAt(candZ)) < 12) {
        continue;
      }
      const h = groundHeightAt(candX, candZ);
      const slope = groundSlopeAt(candX, candZ);
      if (h > WATER_LEVEL + 0.55 && h < 16 && slope < 0.24) {
        sx = candX;
        sz = candZ;
        sy = h;
        break;
      }
    }

    const rig = createAnimalModel(id, species, trophyFactor);
    rig.root.position.set(sx, sy, sz);
    const yaw = Math.random() * Math.PI * 2;
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);

    this.animals.push({
      id,
      species,
      speciesName: meta.name,
      trophyFactor,
      grade,
      basePoints: Math.round(
        meta.basePoints *
          (grade === 'Diamond'
            ? 1.8
            : grade === 'Gold'
              ? 1.4
              : grade === 'Silver'
                ? 1.15
                : 1.0),
      ),
      hp: meta.maxHp,
      maxHp: meta.maxHp,
      state: Math.random() > 0.45 ? 'grazing' : 'wandering',
      stateTimer: 3 + Math.random() * 6,
      rig,
      pos: new THREE.Vector3(sx, sy, sz),
      yaw,
      targetYaw: yaw,
      speed: 0,
      walkPhase: Math.random() * Math.PI * 2,
      alertness: 0,
      attractTarget: null,
      claimed: false,
      despawnTimer: 0,
      lastTrackDist: 0,
      killedZone: 'body',
      killedDist: 0,
      deathTimer: 0,
      deathSide: 1,
      deathStartY: 0.85,
      deathDustSpawned: false,
      attackCooldown: 0,
    });
  }

  private onResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private onPointerLockChange(): void {
    this.pointerLocked =
      document.pointerLockElement === this.renderer.domElement;
    this.emitHud(true);
  }

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }
    this.keys[e.code] = true;

    if (this.phase === 'home') {
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) this.triggerJump();
      } else if (e.code === 'KeyF' && this.aimedPlaqueIndex !== null) {
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock();
        }
        this.onPlaqueInteract(this.aimedPlaqueIndex);
      } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        this.isCrouching = !this.isCrouching;
        this.emitHud(true);
      } else if (e.code === 'KeyU') {
        this.toggleThirdPerson();
      }
      return;
    }

    if (this.phase !== 'playing' || this.isKnockedOut) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && !this.isScoped) {
        this.triggerJump();
      }
    } else if (e.code === 'Digit1') {
      this.switchWeapon('rifle');
    } else if (e.code === 'Digit2') {
      this.switchWeapon('crossbow');
    } else if (e.code === 'Digit3') {
      this.switchWeapon('blowgun');
    } else if (e.code === 'Digit4') {
      this.switchWeapon('rod');
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyB') {
      this.useBandage();
    } else if (e.code === 'KeyQ') {
      this.toggleScope();
    } else if (e.code === 'KeyE') {
      this.triggerElkCall();
    } else if (e.code === 'KeyF') {
      this.interactNearby();
    } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
      this.isCrouching = !this.isCrouching;
      this.emitHud(true);
    } else if (e.code === 'KeyU') {
      this.toggleThirdPerson();
    } else if (e.code === 'KeyP') {
      this.pauseGame();
    }
  }

  private onWheel(e: WheelEvent): void {
    if (this.phase !== 'playing' || Math.abs(e.deltaY) < 4) return;
    const order: WeaponId[] = ['rifle', 'crossbow', 'blowgun', 'rod'];
    const idx = order.indexOf(this.weapon);
    const dir = e.deltaY > 0 ? 1 : -1;
    const next = order[(idx + dir + order.length) % order.length];
    this.switchWeapon(next);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys[e.code] = false;
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.phase !== 'playing' && this.phase !== 'home') return;
    this.sound.ensureUnlocked();

    if (e.button === 2 && this.phase === 'playing') {
      this.toggleScope();
      return;
    }

    if (e.button === 0) {
      if (this.phase === 'playing') {
        this.isPrimaryDown = true;
      }
      if (this.pointerLocked) {
        if (this.phase === 'playing') {
          this.fireRifle();
        } else if (this.phase === 'home' && this.aimedPlaqueIndex !== null) {
          document.exitPointerLock();
          this.onPlaqueInteract(this.aimedPlaqueIndex);
        }
      } else {
        this.isDragging = true;
        this.dragMovedPx = 0;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.requestPointerLockSafe();
      }
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (this.phase !== 'playing' && this.phase !== 'home') return;
    const sens =
      this.isScoped && this.weapon === 'rifle'
        ? 0.00072
        : this.isScoped
          ? 0.00125
          : 0.0021;

    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.25, 1.25);
    } else if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.dragMovedPx += Math.hypot(dx, dy);
      this.yaw -= dx * sens * 1.4;
      this.pitch -= dy * sens * 1.4;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.25, 1.25);
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.button === 0) {
      this.isPrimaryDown = false;
      if (this.isDragging) {
        this.isDragging = false;
        // If user clicked without dragging while pointer lock isn't active, still interact cleanly!
        if (!this.pointerLocked && this.dragMovedPx < 5) {
          if (this.phase === 'playing') {
            this.fireRifle();
          } else if (this.phase === 'home' && this.aimedPlaqueIndex !== null) {
            this.onPlaqueInteract(this.aimedPlaqueIndex);
          }
        }
      }
    }
  }

  private handleRodPrimaryAction(): void {
    const fPhase = this.fishing.getPhase();
    if (fPhase === 'idle') {
      this.camera.updateMatrixWorld();
      _raycaster.setFromCamera(_ndcCenter, this.camera);
      const tipObj =
        this.camDistance > 0.65
          ? this.hunter.fishingRod.tipPoint
          : this.fishingRod.tipPoint;
      tipObj.updateWorldMatrix(true, false);
      tipObj.getWorldPosition(this.fishingTipWorld);
      const castOk = this.fishing.castLine(
        this.fishingTipWorld,
        _raycaster.ray.origin,
        _raycaster.ray.direction,
        this.hasUpgrade('pro_tackle'),
      );
      if (castOk) {
        this.rodCastAnim = 1.0;
        this.emitHud(true);
      }
    } else if (fPhase === 'waiting') {
      this.fishing.cancelCast();
      this.emitHud(true);
    } else if (fPhase === 'bite') {
      this.fishing.hookFish();
      this.emitHud(true);
    }
  }

  public fireRifle(): void {
    if (this.phase !== 'playing') return;
    if (this.weapon === 'rod') {
      this.handleRodPrimaryAction();
      return;
    }
    if (isInCampSafezone(this.playerPos.x, this.playerPos.z)) {
      return;
    }
    if (this.isReloading || this.boltTimer > 0) {
      return;
    }
    if (this.ammo <= 0) {
      this.triggerReload();
      return;
    }

    const spec = WEAPON_SPECS[this.weapon];
    this.ammo--;
    this.weaponAmmo[this.weapon] = this.ammo;
    this.shotsFired++;
    this.boltTimer = spec.fireCooldown;
    this.recoilPitch += this.isScoped ? spec.recoilPitch : spec.recoilPitch * 1.65;
    this.recoilKickZ = spec.recoilKickZ;

    if (this.weapon === 'rifle') {
      this.muzzleFlashTimer = 0.065;
      this.sound.playRifleShot();
      this.sound.playBoltCycle();
    } else if (this.weapon === 'crossbow') {
      this.sound.playCrossbowShot();
    } else {
      this.sound.playBlowgunShot();
    }

    // Spook nearby wildlife within weapon's acoustic radius
    for (const a of this.animals) {
      if (a.state === 'downed') continue;
      const d = a.pos.distanceTo(this.playerPos);
      if (d < spec.spookRadius) {
        if (a.species === 'bear') {
          if (d < BEAR_SHOT_AGGRO_RADIUS) {
            a.state = 'chasing';
            a.stateTimer = 12 + Math.random() * 4;
          } else if (a.state !== 'chasing') {
            a.state = 'alert';
            a.stateTimer = 4;
          }
        } else {
          a.state = 'fleeing';
          a.stateTimer = 7 + Math.random() * 5;
        }
        a.attractTarget = null;
      }
    }

    this.env.outpost.reactNearShot(this.playerPos);

    this.camera.updateMatrixWorld();
    _raycaster.layers.enableAll();
    _raycaster.setFromCamera(_ndcCenter, this.camera);

    const dmgBoost = this.matchAmmoRemaining > 0 ? 1.2 : 1.0;

    // Crossbow & Blowgun fire physical ballistic projectiles
    if (this.weapon === 'crossbow' || this.weapon === 'blowgun') {
      const isBolt = this.weapon === 'crossbow';
      const hasLimbs = isBolt && this.hasUpgrade('crossbow_limbs');
      const hasVenom = !isBolt && this.hasUpgrade('blowgun_venom');
      const speed = isBolt ? (hasLimbs ? 96 : 76) : 46;
      const gravity = isBolt ? (hasLimbs ? 5.4 : 7.8) : 9.2;
      const weaponMult = (hasLimbs ? 1.25 : hasVenom ? 1.35 : 1.0) * dmgBoost;
      const startPos = _raycaster.ray.origin
        .clone()
        .addScaledVector(_raycaster.ray.direction, 0.72);
      const vel = _raycaster.ray.direction.clone().multiplyScalar(speed);
      const mesh = isBolt ? createCrossbowBoltMesh() : createBlowgunDartMesh();
      mesh.position.copy(startPos);
      _projQuat.setFromUnitVectors(_negZ, _raycaster.ray.direction);
      mesh.quaternion.copy(_projQuat);
      this.scene.add(mesh);

      this.projectiles.push({
        kind: isBolt ? 'bolt' : 'dart',
        mesh,
        pos: startPos,
        vel,
        gravity,
        age: 0,
        maxAge: 4.5,
        vitalDmg: Math.round(spec.vitalDmg * weaponMult),
        bodyDmg: Math.round(spec.bodyDmg * weaponMult),
      });

      if (this.ammo === 0) {
        const autoReloadWeapon = this.weapon;
        window.setTimeout(() => {
          if (
            !this.disposed &&
            this.phase === 'playing' &&
            this.weapon === autoReloadWeapon &&
            this.ammo === 0
          ) {
            this.triggerReload();
          }
        }, isBolt ? 420 : 620);
      }

      this.emitHud(true);
      return;
    }

    // Collect hit target meshes from active living animals, poachers & downed carcasses
    const animalTargets: THREE.Object3D[] = [];
    const poacherTargets: THREE.Object3D[] = [];
    const downedTargets: THREE.Object3D[] = [];
    for (const a of this.animals) {
      if (a.state !== 'downed') {
        animalTargets.push(...a.rig.hitTargets);
      } else {
        downedTargets.push(...a.rig.hitTargets);
      }
    }
    for (const p of this.poachers) {
      if (p.alive) {
        poacherTargets.push(...p.rig.hitTargets);
      }
    }

    const animalHits = _raycaster.intersectObjects(animalTargets, false);
    const poacherHits = _raycaster.intersectObjects(poacherTargets, false);
    const downedHits = _raycaster.intersectObjects(downedTargets, false);
    const envHits = _raycaster.intersectObjects(
      [this.terrainMesh, ...this.env.raycastBlockers],
      false,
    );

    const closestEnvDist = envHits.length > 0 ? envHits[0].distance : 450;
    const closestAnimalDist = animalHits.length > 0 ? animalHits[0].distance : Infinity;
    const closestPoacherDist = poacherHits.length > 0 ? poacherHits[0].distance : Infinity;
    let tracerEnd = _raycaster.ray.origin
      .clone()
      .addScaledVector(_raycaster.ray.direction, Math.min(closestEnvDist, 220));

    if (closestPoacherDist < closestAnimalDist && closestPoacherDist < closestEnvDist) {
      const hit = poacherHits[0];
      tracerEnd = hit.point.clone();
      const poacherId = hit.object.userData.poacherId as string;
      const hitZone = (hit.object.userData.hitZone as HitZone) || 'body';
      const poacher = this.poachers.find((x) => x.id === poacherId);
      if (poacher) {
        const distM = Math.max(1, Math.round(hit.distance));
        const baseDmg = hitZone === 'head' ? 120 : 50;
        this.damagePoacher(
          poacher,
          hitZone,
          Math.round(baseDmg * dmgBoost),
          distM,
          hit.point,
        );
      }
    } else if (animalHits.length > 0 && animalHits[0].distance < closestEnvDist) {
      const hit = animalHits[0];
      tracerEnd = hit.point.clone();
      const animalId = hit.object.userData.animalId as string;
      const hitZone = (hit.object.userData.hitZone as HitZone) || 'body';
      const animal = this.animals.find((a) => a.id === animalId);

      const visibleHit = animalHits.find(
        (h) =>
          h.object.userData.animalId === animalId &&
          ((h.object as THREE.Mesh).material as THREE.Material).visible !== false,
      );
      if (visibleHit) {
        this.attachAnimalBulletHole(visibleHit);
      }

      if (animal && animal.state !== 'downed') {
        this.shotsHit++;
        const distM = Math.max(1, Math.round(hit.distance));
        const baseDmg = hitZone === 'vital' || hitZone === 'head' ? 140 : 58;
        const dmg = Math.round(baseDmg * dmgBoost);
        this.spawnImpactBurst(hit.point, 0xd97706);

        if (this.isMultiplayerActive()) {
          this.mpClient.send({
            type: 'animal:hit',
            animalId: animal.id,
            hitZone,
            damage: dmg,
            distanceMeters: distM,
            shooterX: this.playerPos.x,
            shooterZ: this.playerPos.z,
          });
          if (animal.hp - dmg > 0) {
            this.sound.playHitConfirm(false);
            this.lastHit = {
              id: ++this.hitCounter,
              speciesName: animal.speciesName,
              hitZone,
              distanceMeters: distM,
              scoreAwarded: 25,
              grade: animal.grade,
              isKill: false,
            };
            this.score += 25;
            this.awardCredits(10);
            this.hitFeedbackTimer = 2.4;
          }
        } else {
          animal.hp -= dmg;
          if (animal.hp <= 0) {
            this.handleAnimalKill(animal, hitZone, distM);
          } else {
            // Wounded: grizzlies charge, prey flees
            if (animal.species === 'bear') {
              animal.state = 'chasing';
              animal.stateTimer = 18;
            } else {
              animal.state = 'fleeing';
              animal.stateTimer = 9;
            }
            this.sound.playHitConfirm(false);
            this.lastHit = {
              id: ++this.hitCounter,
              speciesName: animal.speciesName,
              hitZone,
              distanceMeters: distM,
              scoreAwarded: 25,
              grade: animal.grade,
              isKill: false,
            };
            this.score += 25;
            this.awardCredits(10);
            this.hitFeedbackTimer = 2.4;
          }
        }
      }
    } else if (downedHits.length > 0 && downedHits[0].distance < closestEnvDist) {
      const visibleDowned = downedHits.find(
        (h) =>
          ((h.object as THREE.Mesh).material as THREE.Material).visible !== false,
      );
      if (visibleDowned) {
        tracerEnd = visibleDowned.point.clone();
        this.spawnImpactBurst(visibleDowned.point, 0x8a3028);
        this.attachAnimalBulletHole(visibleDowned);
      }
    } else if (envHits.length > 0) {
      const envHit = envHits[0];
      const surfaceKind = envHit.object.userData.surfaceKind as
        | BulletSurfaceKind
        | 'foliage'
        | undefined;
      if (surfaceKind === 'foliage') {
        this.spawnImpactBurst(envHit.point, 0x3d552c);
      } else {
        const holeKind: BulletSurfaceKind =
          surfaceKind === 'wood'
            ? 'wood'
            : surfaceKind === 'stone'
              ? 'stone'
              : 'earth';
        const burstColor =
          holeKind === 'wood'
            ? 0x9c6e3b
            : holeKind === 'stone'
              ? 0x9e9a92
              : 0x7d6b52;
        this.spawnImpactBurst(envHit.point, burstColor);
        this.computeWorldHitNormal(envHit, _hitNormal);
        this.bulletHoles.spawnWorldHole(envHit.point, _hitNormal, holeKind);
      }
    }

    // Visual tracer from muzzle to hit point
    const muzzleWorld = new THREE.Vector3();
    if (this.isThirdPerson && !this.isScoped) {
      this.hunter.rifle.muzzlePoint.getWorldPosition(muzzleWorld);
    } else {
      this.rifle.muzzlePoint.getWorldPosition(muzzleWorld);
      if (this.isScoped) {
        muzzleWorld.copy(this.camera.position).add(new THREE.Vector3(0, -0.06, 0));
      }
    }
    this.spawnTracer(muzzleWorld, tracerEnd);
    if (this.isMultiplayerActive()) {
      this.mpClient.send({
        type: 'player:shot',
        weapon: this.weapon,
        ox: muzzleWorld.x,
        oy: muzzleWorld.y,
        oz: muzzleWorld.z,
        ex: tracerEnd.x,
        ey: tracerEnd.y,
        ez: tracerEnd.z,
        spookRadius: spec.spookRadius,
      });
    }

    if (this.ammo === 0) {
      const autoReloadWeapon = this.weapon;
      window.setTimeout(() => {
        if (
          !this.disposed &&
          this.phase === 'playing' &&
          this.weapon === autoReloadWeapon &&
          this.ammo === 0
        ) {
          this.triggerReload();
        }
      }, 650);
    }

    this.emitHud(true);
  }

  private handleAnimalKill(
    animal: ActiveAnimal,
    hitZone: HitZone,
    distanceMeters: number,
  ): void {
    animal.state = 'downed';
    animal.hp = 0;
    animal.killedZone = hitZone;
    animal.killedDist = distanceMeters;
    animal.despawnTimer = 45; // stays harvestable for 45s

    // Determine fall side from bullet direction relative to animal's forward axis
    const toAnimalX = animal.pos.x - this.playerPos.x;
    const toAnimalZ = animal.pos.z - this.playerPos.z;
    const fwdX = Math.sin(animal.yaw);
    const fwdZ = Math.cos(animal.yaw);
    const crossY = fwdX * toAnimalZ - fwdZ * toAnimalX;
    animal.deathSide = crossY >= 0 ? 1 : -1;
    animal.deathTimer = 0;
    animal.deathStartY = animal.rig.bodyPivot.position.y;
    animal.deathDustSpawned = false;
    animal.speed = Math.min(animal.speed * 0.72, 6.0);

    // Reveal harvest beacon softly once body settles
    animal.rig.beaconRing.visible = true;
    (animal.rig.beaconRing.material as THREE.MeshBasicMaterial).opacity = 0;

    this.harvests++;
    const zoneMult = hitZone === 'vital' ? 1.5 : hitZone === 'head' ? 1.35 : 1.0;
    const distBonus = Math.min(180, Math.round(distanceMeters * 1.1));
    const awarded = Math.round(animal.basePoints * zoneMult + distBonus);
    this.score += awarded;
    this.awardCredits(Math.max(25, Math.round(awarded * 0.45)));
    this.saveHighScoreIfBeaten();

    const record: TrophyRecord = {
      id: animal.id,
      species: animal.species,
      speciesName: animal.speciesName,
      grade: animal.grade,
      trophyFactor: animal.trophyFactor,
      hitZone,
      distanceMeters,
      score: awarded,
      claimedBonus: false,
      timestamp: Date.now(),
    };
    this.trophies = [record, ...this.trophies].slice(0, 30);
    this.persistTrophies();
    this.onTrophyAdded([...this.trophies]);

    const peltPrice = Math.max(45, Math.round(awarded * 0.34));
    this.bag = [
      {
        id: `pelt_${animal.id}`,
        kind: 'game' as const,
        name: `${animal.speciesName} Pelt`,
        detail: `${hitZone} shot · ${distanceMeters} m`,
        grade: animal.grade,
        sellPrice: peltPrice,
        timestamp: Date.now(),
      },
      ...this.bag,
    ].slice(0, 40);
    this.persistEconomy();

    this.lastHit = {
      id: ++this.hitCounter,
      speciesName: animal.speciesName,
      hitZone,
      distanceMeters,
      scoreAwarded: awarded,
      grade: animal.grade,
      isKill: true,
    };
    this.hitFeedbackTimer = 3.5;
    this.sound.playHitConfirm(true);

    // Queue a replacement animal elsewhere in the valley (solo mode only; server handles MP respawns)
    if (!this.isMultiplayerActive()) {
      window.setTimeout(() => {
        if (!this.disposed && !this.isMultiplayerActive()) {
          const pool = MAP_CONFIGS[this.mapId].respawnPool;
          const nextSpecies = pool[Math.floor(Math.random() * pool.length)];
          this.spawnAnimal(nextSpecies, false);
        }
      }, 3500);
    }
  }

  private saveHighScoreIfBeaten(): void {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
      } catch {
        // ignore
      }
    }
  }

  private persistTrophies(): void {
    try {
      localStorage.setItem(TROPHIES_KEY, JSON.stringify(this.trophies));
    } catch {
      // ignore
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3): void {
    const dir = _v1.copy(end).sub(start);
    const len = dir.length();
    if (len < 0.5) return;

    const geo = new THREE.CylinderGeometry(0.014, 0.014, Math.min(len, 18), 5);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe4a0,
      transparent: true,
      opacity: 0.75,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(start).lerp(end, 0.25);
    mesh.lookAt(end);
    this.scene.add(mesh);

    this.tracers.push({
      mesh,
      start: start.clone(),
      end: end.clone(),
      age: 0,
      maxAge: 0.14,
    });
  }

  private computeWorldHitNormal(
    hit: THREE.Intersection,
    out: THREE.Vector3,
  ): THREE.Vector3 {
    if (hit.face) {
      if (
        hit.object instanceof THREE.InstancedMesh &&
        hit.instanceId !== undefined
      ) {
        hit.object.getMatrixAt(hit.instanceId, _m1);
        _m2.multiplyMatrices(hit.object.matrixWorld, _m1);
      } else {
        _m2.copy(hit.object.matrixWorld);
      }
      _n1.getNormalMatrix(_m2);
      out.copy(hit.face.normal).applyMatrix3(_n1).normalize();
    } else {
      out.copy(_raycaster.ray.direction).negate();
    }
    if (out.dot(_raycaster.ray.direction) > 0) {
      out.negate();
    }
    return out;
  }

  private attachAnimalBulletHole(hit: THREE.Intersection): void {
    const mat = (hit.object as THREE.Mesh).material as THREE.Material | undefined;
    if (mat && mat.visible === false) return;
    const parent = hit.object.parent ?? hit.object;
    parent.updateWorldMatrix(true, false);
    const worldNormal = this.computeWorldHitNormal(hit, _hitNormal);
    _m1.copy(parent.matrixWorld).invert();
    _localHitPoint.copy(hit.point).applyMatrix4(_m1);
    _n1.getNormalMatrix(_m1);
    _localHitNormal.copy(worldNormal).applyMatrix3(_n1).normalize();
    this.bulletHoles.attachLocalHole(
      parent,
      _localHitPoint,
      _localHitNormal,
      'hide',
    );
  }

  private spawnImpactBurst(point: THREE.Vector3, colorHex: number): void {
    for (let i = 0; i < 6; i++) {
      const geo = new THREE.SphereGeometry(0.08 + Math.random() * 0.06, 5, 5);
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.75,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(point);
      this.scene.add(mesh);
      this.dustBursts.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.5,
          1.4 + Math.random() * 2.5,
          (Math.random() - 0.5) * 3.5,
        ),
        age: 0,
        maxAge: 0.45,
      });
    }
  }

  private spawnTrackSign(pos: THREE.Vector3, species: SpeciesId): void {
    if (this.tracks.length > 36) {
      const old = this.tracks.shift();
      if (old) {
        this.scene.remove(old.mesh);
        old.mesh.geometry.dispose();
      }
    }
    const geo = new THREE.RingGeometry(0.14, 0.24, 12);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe6a13c,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y + 0.04, pos.z);
    this.scene.add(mesh);
    this.tracks.push({ mesh, pos: pos.clone(), species, age: 0 });
  }

  private findNearbyClaimable(): {
    id: string;
    speciesName: string;
    distance: number;
  } | null {
    let best: { id: string; speciesName: string; distance: number } | null = null;
    for (const a of this.animals) {
      if (a.state !== 'downed' || a.claimed) continue;
      const dist = a.pos.distanceTo(this.playerPos);
      if (dist < 6.0 && (!best || dist < best.distance)) {
        best = {
          id: a.id,
          speciesName: a.speciesName,
          distance: Math.round(dist * 10) / 10,
        };
      }
    }
    return best;
  }

  private findNearbyInteractable(): NearbyInteractable | null {
    let best: NearbyInteractable | null = null;
    for (const npc of this.env.outpost.npcs) {
      const dist = npc.interactPos.distanceTo(this.playerPos);
      if (dist <= npc.interactRadius && (!best || dist < best.distance)) {
        best = {
          kind: npc.kind,
          id: npc.id,
          name: npc.name,
          role: npc.role,
          prompt: npc.prompt,
          distance: Math.round(dist * 10) / 10,
        };
      }
    }
    return best;
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDelta = this.clock.getDelta();
      const delta = Math.min(rawDelta, 0.08);
      this.elapsed += delta;

      this.update(delta);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(delta: number): void {
    // Always animate environment atmosphere & wildlife even on Title screen for alive backdrop
    this.env.update(this.elapsed, delta);

    if (this.phase === 'title') {
      // Gentle cinematic valley overlook pan on title screen
      const panAngle = Math.sin(this.elapsed * 0.14) * 0.26;
      const camX = PLAYER_OVERLOOK.x + Math.sin(this.elapsed * 0.08) * 1.8;
      const camZ = PLAYER_OVERLOOK.z + Math.cos(this.elapsed * 0.08) * 1.4;
      this.camera.position.set(
        camX,
        groundHeightAt(camX, camZ) + 2.4,
        camZ,
      );
      this.camera.rotation.set(-0.07, 1.12 + panAngle, 0, 'YXZ');
      this.rifle.group.visible = false;
      this.crossbow.group.visible = false;
      this.blowgun.group.visible = false;
      this.fishingRod.group.visible = false;
      this.hunter.root.visible = false;
      this.env.outpost.update(this.elapsed, delta, this.camera.position, this.timeOfDay);
      this.fishing.update(this.elapsed, delta, this.fishingTipWorld, this.playerPos, false, false);
      this.updateWildlife(delta);
      this.updatePoachers(delta);
      this.updateRemoteHunters(delta);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'summary') {
      this.updateRemoteHunters(delta);
      return;
    }

    if (this.phase === 'home') {
      this.updateHome(delta);
      this.updateRemoteHunters(delta);
      this.tickMultiplayerSync(delta, false, false);
      return;
    }

    // Expedition timer
    if (this.mode === 'expedition') {
      this.timeRemaining -= delta;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.phase = 'summary';
        this.isScoped = false;
        if (document.pointerLockElement === this.renderer.domElement) {
          document.exitPointerLock();
        }
        this.emitHud(true);
        return;
      }
    }

    // Cooldowns & timers
    if (this.scentMaskRemaining > 0) {
      this.scentMaskRemaining = Math.max(0, this.scentMaskRemaining - delta);
    }
    if (this.matchAmmoRemaining > 0) {
      this.matchAmmoRemaining = Math.max(0, this.matchAmmoRemaining - delta);
    }
    if (this.callCooldown > 0) {
      this.callCooldown = Math.max(0, this.callCooldown - delta);
    }
    if (this.lastCallRingTimer > 0) {
      this.lastCallRingTimer = Math.max(0, this.lastCallRingTimer - delta);
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - delta * 2.4);
    }
    if (this.hitFeedbackTimer > 0) {
      this.hitFeedbackTimer -= delta;
      if (this.hitFeedbackTimer <= 0) {
        this.lastHit = null;
      }
    }
    if (this.isKnockedOut) {
      this.updateWildlife(delta);
      this.updateFX(delta);
      this.updateRemoteHunters(delta);
      this.emitHud(false);
      return;
    }
    if (this.boltTimer > 0) {
      this.boltTimer = Math.max(0, this.boltTimer - delta);
      const boltLift = Math.sin((this.boltTimer / 0.72) * Math.PI);
      this.rifle.boltGroup.rotation.z = boltLift * 0.65;
      this.rifle.boltGroup.position.z = 0.02 + boltLift * 0.045;
      this.hunter.rifle.boltGroup.rotation.z = boltLift * 0.65;
      this.hunter.rifle.boltGroup.position.z = 0.02 + boltLift * 0.045;
    } else {
      this.rifle.boltGroup.rotation.z = 0;
      this.rifle.boltGroup.position.z = 0.02;
      this.hunter.rifle.boltGroup.rotation.z = 0;
      this.hunter.rifle.boltGroup.position.z = 0.02;
    }

    if (this.isReloading) {
      this.reloadTimer -= delta;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        this.ammo = this.maxAmmo;
        this.weaponAmmo[this.weapon] = this.ammo;
      }
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= delta;
      const flashOp = this.muzzleFlashTimer > 0 ? 0.92 : 0;
      (this.rifle.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = flashOp;
      this.rifle.muzzleFlash.rotation.z += delta * 40;
      (this.hunter.rifle.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = flashOp;
      this.hunter.rifle.muzzleFlash.rotation.z += delta * 40;
    } else {
      (this.rifle.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
      (this.hunter.rifle.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Player Movement
    const moveForward =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const moveRight =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    const wantsSprint =
      (this.keys['ShiftLeft'] || this.keys['ShiftRight']) &&
      moveForward > 0 &&
      !this.isCrouching &&
      !this.isScoped &&
      this.stamina > 0.08;

    if (wantsSprint) {
      this.stamina = Math.max(0, this.stamina - delta * 0.24);
    } else {
      const regenRate = this.hasUpgrade('stealth_boots') ? 0.24 : 0.18;
      this.stamina = Math.min(1, this.stamina + delta * regenRate);
    }

    const moveSpeed = wantsSprint
      ? 7.2
      : this.isCrouching
        ? 2.1
        : this.isScoped
          ? 1.7
          : 4.1;

    const isMoving = moveForward !== 0 || moveRight !== 0;
    if (isMoving) {
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      // Forward vector is (-sinY, 0, -cosY), Right vector is (cosY, 0, -sinY)
      _v1.set(
        -sinY * moveForward + cosY * moveRight,
        0,
        -cosY * moveForward - sinY * moveRight,
      );
      if (_v1.lengthSq() > 0.001) {
        _v1.normalize().multiplyScalar(moveSpeed * delta);
        let nx = this.playerPos.x + _v1.x;
        let nz = this.playerPos.z + _v1.z;

        // Keep inside natural valley perimeter
        const distCenter = Math.hypot(nx, nz);
        if (distCenter >= PLAYABLE_RADIUS) {
          const clampScale = PLAYABLE_RADIUS / distCenter;
          nx *= clampScale;
          nz *= clampScale;
        }

        // Prevent walking on deep water unless crossing a bridge (slide cleanly along shoreline)
        if (this.isWalkablePosition(nx, nz)) {
          this.playerPos.x = nx;
          this.playerPos.z = nz;
        } else if (this.isWalkablePosition(nx, this.playerPos.z)) {
          this.playerPos.x = nx;
        } else if (this.isWalkablePosition(this.playerPos.x, nz)) {
          this.playerPos.z = nz;
        }

        // Keep player inside bridge guardrails while crossing
        this.env.bridges.constrainToBridgeSides(this.playerPos);

        // Slide around rock & tree colliders
        for (const col of this.env.colliders) {
          const dx = this.playerPos.x - col.x;
          const dz = this.playerPos.z - col.z;
          const minDist = col.radius + 0.48;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDist * minDist && dSq > 0.0001) {
            const d = Math.sqrt(dSq);
            const pushX = col.x + (dx / d) * minDist;
            const pushZ = col.z + (dz / d) * minDist;
            if (this.isWalkablePosition(pushX, pushZ)) {
              this.playerPos.x = pushX;
              this.playerPos.z = pushZ;
            }
          }
        }
      }

      if (this.isGrounded) {
        const bobRate = wantsSprint ? 11.5 : this.isCrouching ? 5.2 : 7.8;
        this.walkBob += delta * bobRate;
        this.stepAccum += delta * moveSpeed;
        if (this.stepAccum > (wantsSprint ? 2.1 : 1.75)) {
          this.stepAccum = 0;
          const onBridge =
            this.env.bridges.getDeckHeightAt(this.playerPos.x, this.playerPos.z) !== null;
          const rawGround = groundHeightAt(this.playerPos.x, this.playerPos.z);
          const onIce = !onBridge && isRiverFrozen(this.mapId) && rawGround < WATER_LEVEL + 0.06;
          const inWater = !onBridge && !onIce && rawGround < WATER_LEVEL + 0.06;
          this.sound.playFootstep(this.isCrouching, inWater, onIce);
        }
      } else {
        this.walkBob = THREE.MathUtils.damp(this.walkBob, 0, 6, delta);
      }
    } else {
      this.walkBob = THREE.MathUtils.damp(this.walkBob, 0, 8, delta);
    }

    const bridgeY = this.env.bridges.getDeckHeightAt(
      this.playerPos.x,
      this.playerPos.z,
    );
    const rawGroundY = groundHeightAt(this.playerPos.x, this.playerPos.z);
    const groundSurfaceY =
      bridgeY !== null
        ? bridgeY
        : isRiverFrozen(this.mapId)
          ? Math.max(WATER_LEVEL, rawGroundY)
          : rawGroundY;

    if (this.isGrounded && groundSurfaceY < this.playerPos.y - 0.38) {
      this.isGrounded = false;
    }

    if (!this.isGrounded) {
      this.velocityY -= 16.0 * delta;
      this.playerPos.y += this.velocityY * delta;
      if (this.playerPos.y <= groundSurfaceY) {
        this.playerPos.y = groundSurfaceY;
        if (this.velocityY < -2.4) {
          const onIce = bridgeY === null && isRiverFrozen(this.mapId) && rawGroundY < WATER_LEVEL + 0.06;
          const inWater = bridgeY === null && !onIce && rawGroundY < WATER_LEVEL + 0.06;
          this.sound.playFootstep(false, inWater, onIce);
          this.eyeHeight = Math.max(1.25, this.eyeHeight - 0.14);
        }
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else {
      this.playerPos.y = groundSurfaceY;
    }

    // Smooth Crouch & Camera Eye Height
    const targetEye = this.isCrouching ? 1.16 : 1.72;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 11, delta);

    // Hold Breath (Space while scoped)
    this.isHoldingBreath =
      this.isScoped && Boolean(this.keys['Space']) && this.breathMeter > 0.04;
    if (this.isHoldingBreath) {
      const drainRate = this.hasUpgrade('steady_lungs') ? 0.14 : 0.28;
      this.breathMeter = Math.max(0, this.breathMeter - delta * drainRate);
    } else {
      this.breathMeter = Math.min(1, this.breathMeter + delta * 0.22);
    }

    // Scope / Aim FOV Damping
    const targetFov = this.isScoped ? WEAPON_SPECS[this.weapon].scopedFov : 68;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 13, delta);
      this.camera.updateProjectionMatrix();
    }

    // Recoil decay & Breathing sway
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 9, delta);
    this.recoilKickZ = THREE.MathUtils.damp(this.recoilKickZ, 0, 14, delta);

    const swayMult = this.isHoldingBreath
      ? 0.00025
      : this.isCrouching
        ? 0.0012
        : 0.0028;
    const swayX = Math.sin(this.elapsed * 1.45) * swayMult;
    const swayY = Math.cos(this.elapsed * 2.1) * swayMult * 0.7;

    const bobY = isMoving && this.isGrounded ? Math.sin(this.walkBob * 2) * 0.032 : 0;
    const clampedPitch = THREE.MathUtils.clamp(
      this.pitch + this.recoilPitch + swayY,
      -1.35,
      1.35,
    );
    const activeYaw = this.yaw + swayX;

    // Smooth First-Person <-> Third-Person Over-the-Shoulder Camera Distance
    const targetCamDist = this.isThirdPerson && !this.isScoped ? 3.35 : 0;
    this.camDistance = THREE.MathUtils.damp(
      this.camDistance,
      targetCamDist,
      12,
      delta,
    );

    const anchorX = this.playerPos.x;
    const anchorY = this.playerPos.y + this.eyeHeight + bobY;
    const anchorZ = this.playerPos.z;

    if (this.camDistance > 0.02) {
      const tpRatio = this.camDistance / 3.35;
      const cosP = Math.cos(clampedPitch);
      const sinP = Math.sin(clampedPitch);
      const sinY = Math.sin(activeYaw);
      const cosY = Math.cos(activeYaw);

      // Camera looks along (-sinY*cosP, sinP, -cosY*cosP); place behind + right shoulder
      const backX = sinY * cosP * this.camDistance;
      const backY = -sinP * this.camDistance;
      const backZ = cosY * cosP * this.camDistance;
      const shoulderRight = 0.56 * tpRatio;
      const camX = anchorX + backX + cosY * shoulderRight;
      const camZ = anchorZ + backZ - sinY * shoulderRight;
      const minCamY = groundHeightAt(camX, camZ) + 0.35;
      const camY = Math.max(minCamY, anchorY + 0.16 * tpRatio + backY);

      this.camera.position.set(camX, camY, camZ);
    } else {
      this.camera.position.set(anchorX, anchorY, anchorZ);
    }
    this.camera.rotation.set(clampedPitch, activeYaw, 0, 'YXZ');

    // Hunter 3D model update: visible in 3rd-person (full body) AND 1st-person (torso & legs only)
    const isOpticalScopeView =
      this.isScoped &&
      this.weapon !== 'blowgun' &&
      this.camera.fov <= 42;
    const showHunter = !isOpticalScopeView;
    const isFullThirdPerson = this.camDistance > 0.65;

    this.hunter.root.visible = showHunter;
    if (showHunter) {
      const tpRatio = THREE.MathUtils.clamp(this.camDistance / 3.35, 0, 1);
      // Offset body slightly behind eye in first-person so looking down frames chest, vest, and legs cleanly
      const fpBackOffset = 0.18 * (1 - tpRatio);
      this.hunter.root.position.set(
        this.playerPos.x + Math.sin(this.yaw) * fpBackOffset,
        this.playerPos.y,
        this.playerPos.z + Math.cos(this.yaw) * fpBackOffset,
      );
      this.hunter.root.rotation.y = this.yaw;

      // Show head, arms, and backpack only in third-person
      this.hunter.headGroup.visible = isFullThirdPerson;
      this.hunter.armsPivot.visible = isFullThirdPerson;
      this.hunter.packGroup.visible = isFullThirdPerson;
      this.hunter.rifle.group.visible = this.weapon === 'rifle';
      this.hunter.crossbow.group.visible = this.weapon === 'crossbow';
      this.hunter.blowgun.group.visible = this.weapon === 'blowgun';
      this.hunter.fishingRod.group.visible = this.weapon === 'rod';
      this.hunter.crossbow.loadedBolt.visible = this.ammo > 0 && !this.isReloading;

      const crouchDrop = this.isCrouching ? 0.24 : 0;
      const strideBob =
        isMoving && this.isGrounded ? Math.abs(Math.sin(this.walkBob)) * 0.045 : 0;
      this.hunter.hipsPivot.position.y = 0.88 - crouchDrop + strideBob;
      this.hunter.torsoPivot.rotation.x = this.isCrouching ? -0.18 : 0.02;

      const crouchLegBias = this.isCrouching ? 0.34 : 0;
      const legSwing =
        isMoving && this.isGrounded
          ? Math.sin(this.walkBob) * (wantsSprint ? 0.72 : 0.44)
          : 0;
      const leftLegTarget = this.isGrounded ? crouchLegBias + legSwing : 0.28;
      const rightLegTarget = this.isGrounded ? crouchLegBias - legSwing : -0.22;
      this.hunter.leftLeg.rotation.x = THREE.MathUtils.damp(
        this.hunter.leftLeg.rotation.x,
        leftLegTarget,
        14,
        delta,
      );
      this.hunter.rightLeg.rotation.x = THREE.MathUtils.damp(
        this.hunter.rightLeg.rotation.x,
        rightLegTarget,
        14,
        delta,
      );

      this.hunter.headGroup.rotation.x = THREE.MathUtils.clamp(clampedPitch * 0.55, -0.5, 0.5);
      const reloadTilt = this.isReloading
        ? Math.sin((this.reloadTimer / WEAPON_SPECS[this.weapon].reloadTime) * Math.PI) * 0.35
        : 0;
      this.hunter.armsPivot.rotation.x =
        THREE.MathUtils.clamp(clampedPitch * 0.75, -0.75, 0.75) - reloadTilt;
    }

    // First-person weapon viewmodels positioning & reload tilt
    const showFpWeapon =
      this.camDistance <= 0.65 &&
      (!this.isScoped || this.weapon === 'blowgun' || this.camera.fov > 42);
    this.rifle.group.visible = showFpWeapon && this.weapon === 'rifle';
    this.crossbow.group.visible = showFpWeapon && this.weapon === 'crossbow';
    this.blowgun.group.visible = showFpWeapon && this.weapon === 'blowgun';
    this.fishingRod.group.visible = showFpWeapon && this.weapon === 'rod';
    this.crossbow.loadedBolt.visible = this.ammo > 0 && !this.isReloading;

    const reloadDip = this.isReloading
      ? Math.sin((this.reloadTimer / WEAPON_SPECS[this.weapon].reloadTime) * Math.PI) * 0.14
      : 0;
    const bobX = isMoving && this.isGrounded ? Math.cos(this.walkBob) * 0.012 : 0;
    const jumpSpringY = !this.isGrounded
      ? THREE.MathUtils.clamp(-this.velocityY * 0.004, -0.024, 0.024)
      : 0;

    if (this.rodCastAnim > 0) {
      this.rodCastAnim = Math.max(0, this.rodCastAnim - delta * 2.8);
    }
    const isReelingInput =
      this.weapon === 'rod' && (this.isPrimaryDown || Boolean(this.keys['KeyF']));
    if (this.fishing.getPhase() === 'reeling' && isReelingInput) {
      this.rodReelAnim += delta * 14;
    }

    if (this.weapon === 'rifle') {
      this.rifle.group.position.set(
        0.21 + bobX,
        -0.21 - reloadDip + Math.abs(bobX) * 0.5 + jumpSpringY,
        -0.44 + this.recoilKickZ,
      );
      this.rifle.group.rotation.set(
        this.recoilPitch * 0.9 - reloadDip * 2.2,
        reloadDip * 1.4,
        0,
      );
    } else if (this.weapon === 'crossbow') {
      this.crossbow.group.position.set(
        0.21 + bobX,
        -0.22 - reloadDip + Math.abs(bobX) * 0.5 + jumpSpringY,
        -0.4 + this.recoilKickZ,
      );
      this.crossbow.group.rotation.set(
        this.recoilPitch * 0.85 - reloadDip * 1.8,
        reloadDip * 1.2,
        0,
      );
    } else if (this.weapon === 'blowgun') {
      const aimX = this.isScoped ? 0.045 : 0.16;
      const aimY = this.isScoped ? -0.095 : -0.17;
      this.blowgun.group.position.set(
        aimX + bobX * (this.isScoped ? 0.35 : 1),
        aimY - reloadDip + Math.abs(bobX) * 0.4 + jumpSpringY,
        -0.34 + this.recoilKickZ,
      );
      this.blowgun.group.rotation.set(
        this.recoilPitch * 0.5 - reloadDip * 1.5,
        this.isScoped ? 0.04 : reloadDip * 1.0,
        0,
      );
    } else {
      const castPitch = Math.sin(this.rodCastAnim * Math.PI) * -0.58;
      const tensionBend =
        this.fishing.getPhase() === 'reeling'
          ? -0.12 - this.fishing.getTension() * 0.28
          : this.fishing.getPhase() === 'bite'
            ? -0.12 - Math.abs(Math.sin(this.elapsed * 18)) * 0.08
            : 0;
      this.fishingRod.group.position.set(
        0.22 + bobX,
        -0.22 + Math.abs(bobX) * 0.45 + jumpSpringY,
        -0.34,
      );
      this.fishingRod.group.rotation.set(0.18 + castPitch, 0.04, 0);
      this.fishingRod.rodPivot.rotation.x = tensionBend;
      this.fishingRod.reelHandle.rotation.x = this.rodReelAnim;
      this.hunter.fishingRod.rodPivot.rotation.x = tensionBend;
      this.hunter.fishingRod.reelHandle.rotation.x = this.rodReelAnim;
    }

    // Update fishing mechanics & creek fish animation
    this.camera.updateMatrixWorld();
    const activeTip =
      isFullThirdPerson ? this.hunter.fishingRod.tipPoint : this.fishingRod.tipPoint;
    activeTip.updateWorldMatrix(true, false);
    activeTip.getWorldPosition(this.fishingTipWorld);

    if (this.weapon === 'rod' && this.fishing.getPhase() === 'idle') {
      _raycaster.setFromCamera(_ndcCenter, this.camera);
      this.fishing.updateCastReadiness(
        _raycaster.ray.origin,
        _raycaster.ray.direction,
      );
    }

    const fishRes = this.fishing.update(
      this.elapsed,
      delta,
      this.fishingTipWorld,
      this.playerPos,
      isReelingInput,
      this.hasUpgrade('pro_tackle'),
    );
    if (fishRes.caught) {
      this.score += fishRes.caught.scoreAwarded;
      this.awardCredits(fishRes.caught.creditsAwarded);
      const fishSellPrice = Math.max(25, Math.round(fishRes.caught.creditsAwarded * 1.15));
      this.bag = [
        {
          id: `fish_${++this.bagSeq}_${Date.now()}`,
          kind: 'fish' as const,
          name: fishRes.caught.speciesName,
          detail: `${fishRes.caught.weightKg.toFixed(2)} kg`,
          grade: fishRes.caught.grade,
          sellPrice: fishSellPrice,
          timestamp: Date.now(),
        },
        ...this.bag,
      ].slice(0, 40);
      this.persistEconomy();
      this.saveHighScoreIfBeaten();
      if (this.isMultiplayerActive()) {
        this.mpClient.send({
          type: 'player:fish_caught',
          speciesName: fishRes.caught.speciesName,
          grade: fishRes.caught.grade,
          weightKg: fishRes.caught.weightKg,
        });
      }
      this.emitHud(true);
    } else if (fishRes.biteStarted || fishRes.snapped) {
      this.emitHud(true);
    }
    this.tickMultiplayerSync(delta, isMoving, wantsSprint);
    this.updateRemoteHunters(delta);

    // Live laser rangefinder & target identification when scoped (throttled to 12Hz)
    this.rangeScanTimer += delta;
    if (this.rangeScanTimer > 0.08) {
      this.rangeScanTimer = 0;
      this.updateRangefinder();
    }

    // Auto-claim if player walks very close (within 2.6m) to a downed animal
    const near = this.findNearbyClaimable();
    if (near && near.distance < 2.6) {
      this.claimNearbyTrophy();
    }

    // Auto-loot dropped poacher credits when walking right over them
    const nearLoot = this.findNearbyLoot();
    if (nearLoot && nearLoot.distance < LOOT_AUTO_PICKUP_RANGE) {
      this.lootNearbyCredits();
    }

    const nowInSafezone = isInCampSafezone(this.playerPos.x, this.playerPos.z);
    if (!this.wasInSafezone && nowInSafezone) {
      this.sound.playSafezoneChime();
    }
    this.wasInSafezone = nowInSafezone;

    this.env.outpost.update(this.elapsed, delta, this.playerPos, this.timeOfDay);
    this.updateWildlife(delta);
    this.updatePoachers(delta);
    this.updateProjectiles(delta);
    this.updateFX(delta);

    this.hudEmitAccum += delta;
    if (this.hudEmitAccum > 0.07) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  private updateRangefinder(): void {
    this.camera.updateMatrixWorld();
    _raycaster.layers.enableAll();
    _raycaster.setFromCamera(_ndcCenter, this.camera);

    const targets: THREE.Object3D[] = [this.terrainMesh, ...this.env.raycastBlockers];
    for (const a of this.animals) {
      if (a.state !== 'downed') targets.push(...a.rig.hitTargets);
    }
    for (const p of this.poachers) {
      if (p.alive) targets.push(...p.rig.hitTargets);
    }
    const hits = _raycaster.intersectObjects(targets, false);
    if (hits.length > 0 && hits[0].distance < 350) {
      this.rangeMeters = Math.round(hits[0].distance);
      const aId = hits[0].object.userData.animalId as string | undefined;
      const pId = hits[0].object.userData.poacherId as string | undefined;
      if (pId) {
        this.hoveredSpecies = 'Poacher (Hostile)';
      } else if (aId) {
        const a = this.animals.find((x) => x.id === aId);
        this.hoveredSpecies = a ? `${a.speciesName} (${a.grade})` : null;
      } else {
        this.hoveredSpecies = null;
      }
    } else {
      this.rangeMeters = null;
      this.hoveredSpecies = null;
    }
  }

  private updateWildlife(delta: number): void {
    const baseNoise = this.isCrouching
      ? 11
      : this.keys['ShiftLeft']
        ? 34
        : 20;
    const bootMult = this.hasUpgrade('stealth_boots') ? 0.7 : 1.0;
    const scentMult = this.scentMaskRemaining > 0 ? 0.5 : 1.0;
    const playerNoiseRadius = baseNoise * bootMult * scentMult;

    for (let i = this.animals.length - 1; i >= 0; i--) {
      const a = this.animals[i];
      const meta = SPECIES_META[a.species];

      if (a.state === 'downed') {
        a.deathTimer += delta;

        // Carry residual forward momentum into a short terrain slide
        if (a.speed > 0.04) {
          const slideStep = a.speed * delta;
          const nx = a.pos.x + Math.sin(a.yaw) * slideStep;
          const nz = a.pos.z + Math.cos(a.yaw) * slideStep;
          a.pos.set(nx, groundHeightAt(nx, nz), nz);
          a.rig.root.position.copy(a.pos);
          a.speed = THREE.MathUtils.damp(a.speed, 0, 5.5, delta);
        }

        const restY = Math.max(0.2, a.rig.baseHipHeight * 0.3);

        // Stage 1 (0..0.18s): Stagger / knee buckle; Stage 2 (0.18..0.62s): Roll onto side; Stage 3 (0.62..0.82s): Ground settle bounce
        const tDrop = THREE.MathUtils.clamp(a.deathTimer / 0.58, 0, 1);
        const easeDrop = tDrop * tDrop * (3 - 2 * tDrop);
        const bounce =
          a.deathTimer > 0.5 && a.deathTimer < 0.85
            ? Math.sin(((a.deathTimer - 0.5) / 0.35) * Math.PI) * 0.055
            : 0;

        a.rig.bodyPivot.position.y =
          THREE.MathUtils.lerp(a.deathStartY, restY, easeDrop) + bounce;

        const tRoll = THREE.MathUtils.clamp((a.deathTimer - 0.12) / 0.48, 0, 1);
        const easeRoll = 1 - Math.pow(1 - tRoll, 3);
        const rollBounce =
          a.deathTimer > 0.55 && a.deathTimer < 0.88
            ? Math.sin(((a.deathTimer - 0.55) / 0.33) * Math.PI) * -0.09
            : 0;
        a.rig.bodyPivot.rotation.z =
          a.deathSide * (easeRoll * (Math.PI / 2.08) + rollBounce);
        a.rig.bodyPivot.rotation.x =
          THREE.MathUtils.lerp(0, 0.08, easeRoll) * (1 - tRoll * 0.4);

        // Head/neck snaps briefly on hit then relaxes limp onto the grass
        const targetNeckX = a.deathTimer < 0.16 ? -0.24 : 0.46;
        a.rig.neckPivot.rotation.x = THREE.MathUtils.damp(
          a.rig.neckPivot.rotation.x,
          targetNeckX,
          a.deathTimer < 0.16 ? 18 : 7,
          delta,
        );
        a.rig.headPivot.rotation.z = THREE.MathUtils.damp(
          a.rig.headPivot.rotation.z,
          a.deathSide * 0.26,
          6,
          delta,
        );

        // Legs buckle and splay naturally
        const legTargetsX = [0.65, -0.45, 0.55, -0.52];
        const legTargetsZ = [
          a.deathSide * 0.28,
          a.deathSide * 0.18,
          a.deathSide * 0.34,
          a.deathSide * 0.2,
        ];
        for (let l = 0; l < 4; l++) {
          a.rig.legs[l].rotation.x = THREE.MathUtils.damp(
            a.rig.legs[l].rotation.x,
            legTargetsX[l],
            8,
            delta,
          );
          a.rig.legs[l].rotation.z = THREE.MathUtils.damp(
            a.rig.legs[l].rotation.z,
            legTargetsZ[l],
            8,
            delta,
          );
        }

        // Dust puff on body impact with ground
        if (!a.deathDustSpawned && a.deathTimer >= 0.46) {
          a.deathDustSpawned = true;
          _v1.set(a.pos.x, a.pos.y + 0.18, a.pos.z);
          this.spawnImpactBurst(_v1, 0x8f826a);
        }

        // Fade in harvest beacon ring smoothly after collapse
        if (a.deathTimer > 0.55 && !a.claimed) {
          const mat = a.rig.beaconRing.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.min(0.72, (a.deathTimer - 0.55) * 1.6);
        }

        a.rig.beaconRing.rotation.z += delta * 1.4;
        a.despawnTimer -= delta;
        if (a.despawnTimer <= 0) {
          this.scene.remove(a.rig.root);
          this.animals.splice(i, 1);
        }
        continue;
      }

      const isMp = this.isMultiplayerActive();
      if (isMp) {
        if (a.netTargetPos) {
          a.pos.lerp(a.netTargetPos, Math.min(1, delta * 9));
        }
        let dYaw = a.targetYaw - a.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        a.yaw += dYaw * Math.min(1, delta * 9);
        a.rig.root.position.copy(a.pos);
        a.rig.root.rotation.y = a.yaw;

        if (a.speed > 0.15) {
          const isFast = a.state === 'fleeing' || a.state === 'chasing';
          const freq = isFast ? 11.5 : 5.2;
          a.walkPhase += delta * freq;
          const amp = isFast ? 0.58 : 0.34;
          a.rig.legs[0].rotation.x = Math.sin(a.walkPhase) * amp;
          a.rig.legs[1].rotation.x = Math.sin(a.walkPhase + Math.PI * 0.85) * amp;
          a.rig.legs[2].rotation.x = Math.sin(a.walkPhase + Math.PI) * amp;
          a.rig.legs[3].rotation.x = Math.sin(a.walkPhase + Math.PI * 0.15) * amp;
          a.rig.bodyPivot.position.y =
            a.rig.baseHipHeight +
            Math.abs(Math.sin(a.walkPhase)) * (isFast ? 0.14 : 0.04);
        } else {
          a.rig.legs.forEach((leg) => {
            leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 8, delta);
          });
        }
        const targetNeckPitch =
          a.state === 'grazing'
            ? 0.58 + Math.sin(this.elapsed * 2.1 + a.walkPhase) * 0.08
            : a.state === 'alert'
              ? -0.14
              : 0.05;
        a.rig.neckPivot.rotation.x = THREE.MathUtils.damp(
          a.rig.neckPivot.rotation.x,
          targetNeckPitch,
          4.5,
          delta,
        );
        continue;
      }

      const distToPlayer = a.pos.distanceTo(this.playerPos);

      // Spook / aggro detection based on distance & player stealth
      // Grizzlies ALWAYS aggro & attack within 5m even without shooting or while stealthing
      const isBear = a.species === 'bear';
      const detectRadius = isBear
        ? Math.max(
            BEAR_ATTACK_RANGE,
            (this.isCrouching ? 10 : this.keys['ShiftLeft'] ? 18 : 14) *
              bootMult *
              scentMult,
          )
        : playerNoiseRadius;
      const playerInSafezone = isInCampSafezone(this.playerPos.x, this.playerPos.z);
      if (
        this.phase === 'playing' &&
        !this.isKnockedOut &&
        !playerInSafezone &&
        distToPlayer < detectRadius
      ) {
        if (isBear) {
          if (a.state !== 'chasing') {
            a.state = 'chasing';
            a.stateTimer = 10 + Math.random() * 4;
            a.attractTarget = null;
          }
        } else if (a.state !== 'fleeing') {
          a.state = 'fleeing';
          a.stateTimer = 7 + Math.random() * 4;
          a.attractTarget = null;
        }
      } else if (
        this.phase === 'playing' &&
        !this.isKnockedOut &&
        !playerInSafezone &&
        distToPlayer < detectRadius + (isBear ? 8 : 14) &&
        a.state !== 'fleeing' &&
        a.state !== 'chasing' &&
        a.state !== 'alert'
      ) {
        a.state = 'alert';
        a.stateTimer = 3.2;
      }

      a.stateTimer -= delta;
      a.attackCooldown = Math.max(0, (a.attackCooldown ?? 0) - delta);

      if (a.state === 'chasing') {
        if (this.phase !== 'playing' || this.isKnockedOut || playerInSafezone) {
          a.state = 'wandering';
          a.stateTimer = 4 + Math.random() * 4;
          const outDx = a.pos.x - CAMP_SAFEZONE_CENTER.x;
          const outDz = a.pos.z - CAMP_SAFEZONE_CENTER.z;
          a.targetYaw = Math.atan2(outDx, outDz);
        } else {
          // Charge directly toward player and swipe only at close proximity
          _v1.copy(this.playerPos).sub(a.pos);
          _v1.y = 0;
          const horizDist = _v1.length();
          const vertDist = Math.abs(this.playerPos.y - a.pos.y);
          if (horizDist > 0.1) {
            a.targetYaw = Math.atan2(_v1.x, _v1.z);
          }
          if (horizDist <= BEAR_ATTACK_RANGE && vertDist <= BEAR_VERTICAL_ATTACK_RANGE) {
            a.speed = THREE.MathUtils.damp(a.speed, 0, 10, delta);
            if ((a.attackCooldown ?? 0) <= 0) {
              a.attackCooldown = BEAR_ATTACK_COOLDOWN;
              this.applyPlayerDamage(BEAR_DAMAGE);
            }
          } else {
            a.speed = THREE.MathUtils.damp(a.speed, 7.6, 6.5, delta);
          }
          if (a.stateTimer <= 0 && distToPlayer > BEAR_DISENGAGE_DIST) {
            a.state = 'wandering';
            a.stateTimer = 4 + Math.random() * 5;
          }
        }
      } else if (a.state === 'fleeing') {
        // Steer directly away from player
        _v1.copy(a.pos).sub(this.playerPos);
        _v1.y = 0;
        if (_v1.lengthSq() > 0.01) {
          a.targetYaw = Math.atan2(_v1.x, _v1.z);
        }
        a.speed = THREE.MathUtils.damp(a.speed, meta.fleeSpeed, 6, delta);
        if (a.stateTimer <= 0 && distToPlayer > 48) {
          a.state = 'grazing';
          a.stateTimer = 4 + Math.random() * 5;
        }
      } else if (a.state === 'attracted' && a.attractTarget) {
        _v1.copy(a.attractTarget).sub(a.pos);
        _v1.y = 0;
        if (_v1.length() < 16 || a.stateTimer <= 0) {
          a.state = 'alert';
          a.stateTimer = 4;
          a.attractTarget = null;
        } else {
          a.targetYaw = Math.atan2(_v1.x, _v1.z);
          a.speed = THREE.MathUtils.damp(a.speed, meta.walkSpeed * 1.15, 5, delta);
        }
      } else if (a.state === 'alert') {
        a.speed = THREE.MathUtils.damp(a.speed, 0, 8, delta);
        _v1.copy(this.playerPos).sub(a.pos);
        a.targetYaw = Math.atan2(_v1.x, _v1.z);
        if (a.stateTimer <= 0) {
          a.state = 'wandering';
          a.stateTimer = 5 + Math.random() * 6;
          a.targetYaw += (Math.random() - 0.5) * 2.2;
        }
      } else if (a.state === 'wandering') {
        a.speed = THREE.MathUtils.damp(a.speed, meta.walkSpeed, 4, delta);
        if (a.stateTimer <= 0) {
          a.state = 'grazing';
          a.stateTimer = 4 + Math.random() * 6;
        }
      } else {
        // grazing
        a.speed = THREE.MathUtils.damp(a.speed, 0, 6, delta);
        if (a.stateTimer <= 0) {
          a.state = 'wandering';
          a.stateTimer = 5 + Math.random() * 7;
          a.targetYaw = a.yaw + (Math.random() - 0.5) * 2.5;
        }
      }

      // Keep inside valley
      const rFromCenter = Math.hypot(a.pos.x, a.pos.z);
      if (rFromCenter > PLAYABLE_RADIUS - 10) {
        a.targetYaw = Math.atan2(-a.pos.x, -a.pos.z);
      }

      // Smoothly turn yaw
      let diff = a.targetYaw - a.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate =
        a.state === 'chasing' ? 5.8 : a.state === 'fleeing' ? 5.5 : 2.6;
      a.yaw += diff * Math.min(1, delta * turnRate);

      // Move forward
      if (a.speed > 0.05) {
        const moveStep = a.speed * delta;
        const nx = a.pos.x + Math.sin(a.yaw) * moveStep;
        const nz = a.pos.z + Math.cos(a.yaw) * moveStep;
        const bridgeDeckY = this.env.bridges.getDeckHeightAt(nx, nz);
        const frozen = isRiverFrozen(this.mapId);
        const rawNy = bridgeDeckY !== null ? bridgeDeckY : groundHeightAt(nx, nz);
        const ny = bridgeDeckY !== null ? bridgeDeckY : frozen ? Math.max(WATER_LEVEL, rawNy) : rawNy;

        // Keep wildlife out of deep open water unless crossing a bridge or frozen river, and out of camp safezone
        if (isInCampSafezone(nx, nz, 1.0)) {
          const outDx = a.pos.x - CAMP_SAFEZONE_CENTER.x;
          const outDz = a.pos.z - CAMP_SAFEZONE_CENTER.z;
          const outLen = Math.hypot(outDx, outDz) || 1;
          a.targetYaw = Math.atan2(outDx, outDz);
          if (outLen < CAMP_SAFEZONE_RADIUS + 1.0) {
            const px = CAMP_SAFEZONE_CENTER.x + (outDx / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
            const pz = CAMP_SAFEZONE_CENTER.z + (outDz / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
            const py = groundHeightAt(px, pz);
            a.pos.set(px, frozen ? Math.max(WATER_LEVEL, py) : py, pz);
          }
        } else if (bridgeDeckY === null && !frozen && rawNy < WATER_LEVEL - 0.05) {
          a.targetYaw += 1.4;
        } else {
          a.pos.set(nx, ny, nz);
          a.lastTrackDist += moveStep;
          if (a.lastTrackDist > 6.5 && distToPlayer < 85 && bridgeDeckY === null && (!frozen || rawNy >= WATER_LEVEL)) {
            a.lastTrackDist = 0;
            this.spawnTrackSign(a.pos, a.species);
          }
        }
      } else {
        const frozen = isRiverFrozen(this.mapId);
        // Ensure even stationary animals never end up inside the camp safezone
        if (isInCampSafezone(a.pos.x, a.pos.z, 0.8)) {
          const outDx = a.pos.x - CAMP_SAFEZONE_CENTER.x;
          const outDz = a.pos.z - CAMP_SAFEZONE_CENTER.z;
          const outLen = Math.hypot(outDx, outDz) || 1;
          const px = CAMP_SAFEZONE_CENTER.x + (outDx / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
          const pz = CAMP_SAFEZONE_CENTER.z + (outDz / outLen) * (CAMP_SAFEZONE_RADIUS + 1.15);
          const py = groundHeightAt(px, pz);
          a.pos.set(px, frozen ? Math.max(WATER_LEVEL, py) : py, pz);
        } else {
          const curBridgeY = this.env.bridges.getDeckHeightAt(a.pos.x, a.pos.z);
          const curGroundY = groundHeightAt(a.pos.x, a.pos.z);
          a.pos.y =
            curBridgeY !== null
              ? curBridgeY
              : frozen
                ? Math.max(WATER_LEVEL, curGroundY)
                : curGroundY;
        }
      }

      a.rig.root.position.copy(a.pos);
      a.rig.root.rotation.y = a.yaw;

      // Leg & Neck procedural animation
      if (a.speed > 0.15) {
        const isFast = a.state === 'fleeing' || a.state === 'chasing';
        const freq = a.state === 'chasing' ? 10.5 : isFast ? 11.5 : 5.2;
        a.walkPhase += delta * freq;
        const amp = isFast ? 0.58 : 0.34;
        a.rig.legs[0].rotation.x = Math.sin(a.walkPhase) * amp;
        a.rig.legs[1].rotation.x = Math.sin(a.walkPhase + Math.PI * 0.85) * amp;
        a.rig.legs[2].rotation.x = Math.sin(a.walkPhase + Math.PI) * amp;
        a.rig.legs[3].rotation.x = Math.sin(a.walkPhase + Math.PI * 0.15) * amp;
        a.rig.bodyPivot.position.y =
          a.rig.baseHipHeight +
          Math.abs(Math.sin(a.walkPhase)) * (isFast ? 0.14 : 0.04);
      } else {
        a.rig.legs.forEach((leg) => {
          leg.rotation.x = THREE.MathUtils.damp(leg.rotation.x, 0, 8, delta);
        });
      }

      // Grazing neck dip vs alert head up vs charging predator head
      const targetNeckPitch =
        a.state === 'grazing'
          ? 0.58 + Math.sin(this.elapsed * 2.1 + a.walkPhase) * 0.08
          : a.state === 'alert'
            ? -0.14
            : a.state === 'chasing'
              ? 0.22
              : 0.05;
      a.rig.neckPivot.rotation.x = THREE.MathUtils.damp(
        a.rig.neckPivot.rotation.x,
        targetNeckPitch,
        4.5,
        delta,
      );
      a.rig.headPivot.rotation.y =
        a.state === 'alert' ? Math.sin(this.elapsed * 2.2) * 0.22 : 0;
    }
  }

  private updateFX(delta: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.age += delta;
      const p = t.age / t.maxAge;
      if (p >= 1) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        t.mesh.position.lerpVectors(t.start, t.end, 0.25 + p * 0.75);
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.75;
      }
    }

    for (let i = this.dustBursts.length - 1; i >= 0; i--) {
      const b = this.dustBursts[i];
      b.age += delta;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.dustBursts.splice(i, 1);
      } else {
        b.vel.y -= 6.5 * delta;
        b.mesh.position.addScaledVector(b.vel, delta);
        const s = 1 + (b.age / b.maxAge) * 1.4;
        b.mesh.scale.setScalar(s);
        (b.mesh.material as THREE.MeshBasicMaterial).opacity =
          (1 - b.age / b.maxAge) * 0.7;
      }
    }

    for (let i = this.tracks.length - 1; i >= 0; i--) {
      const tr = this.tracks[i];
      tr.age += delta;
      if (tr.age > 28) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.tracks.splice(i, 1);
      } else if (tr.age > 20) {
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity =
          0.48 * (1 - (tr.age - 20) / 8);
      }
    }
  }

  private computeCompassMarkers(): CompassMarker[] {
    const markers: CompassMarker[] = [];
    // Forward direction in XZ from yaw: (-sin(yaw), -cos(yaw))
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);

    for (const a of this.animals) {
      if (a.state === 'downed' && !a.claimed) {
        const dx = a.pos.x - this.playerPos.x;
        const dz = a.pos.z - this.playerPos.z;
        const dist = Math.round(Math.hypot(dx, dz));
        const angWorld = Math.atan2(dx, dz);
        const fwdAng = Math.atan2(fwdX, fwdZ);
        let rel = ((fwdAng - angWorld) * 180) / Math.PI;
        while (rel > 180) rel -= 360;
        while (rel < -180) rel += 360;
        markers.push({
          id: a.id,
          angleDeg: rel,
          distance: dist,
          kind: 'downed',
          species: a.species,
        });
      }
    }

    // Also mark nearby attracted or close animals when player uses Call
    if (this.lastCallRingTimer > 0) {
      for (const a of this.animals) {
        if (a.state === 'attracted') {
          const dx = a.pos.x - this.playerPos.x;
          const dz = a.pos.z - this.playerPos.z;
          const dist = Math.round(Math.hypot(dx, dz));
          const angWorld = Math.atan2(dx, dz);
          const fwdAng = Math.atan2(fwdX, fwdZ);
          let rel = ((fwdAng - angWorld) * 180) / Math.PI;
          while (rel > 180) rel -= 360;
          while (rel < -180) rel += 360;
          markers.push({
            id: `call_${a.id}`,
            angleDeg: rel,
            distance: dist,
            kind: 'call',
            species: a.species,
          });
        }
      }
    }

    // Mark Outfitter Shop on compass when player ventures > 16m from spawn camp
    const shopDx = this.env.outpost.shopPos.x - this.playerPos.x;
    const shopDz = this.env.outpost.shopPos.z - this.playerPos.z;
    const shopDist = Math.round(Math.hypot(shopDx, shopDz));
    if (shopDist > 16) {
      const angWorld = Math.atan2(shopDx, shopDz);
      const fwdAng = Math.atan2(fwdX, fwdZ);
      let rel = ((fwdAng - angWorld) * 180) / Math.PI;
      while (rel > 180) rel -= 360;
      while (rel < -180) rel += 360;
      markers.push({
        id: 'outfitter_shop',
        angleDeg: rel,
        distance: shopDist,
        kind: 'shop',
      });
    }

    // Mark fellow hunters in the same multiplayer room
    for (const [id, p] of this.mpPlayers.entries()) {
      if (id === this.mpSelfId || p.location !== 'field') continue;
      const dx = p.x - this.playerPos.x;
      const dz = p.z - this.playerPos.z;
      const dist = Math.round(Math.hypot(dx, dz));
      const angWorld = Math.atan2(dx, dz);
      const fwdAng = Math.atan2(fwdX, fwdZ);
      let rel = ((fwdAng - angWorld) * 180) / Math.PI;
      while (rel > 180) rel -= 360;
      while (rel < -180) rel += 360;
      markers.push({
        id: `hunter_${id}`,
        angleDeg: rel,
        distance: dist,
        kind: 'hunter',
        color: p.color,
      });
    }

    return markers;
  }

  private buildMinimapSnapshot(): MinimapSnapshot {
    const markers: MinimapMarker[] = [];

    for (const a of this.animals) {
      if (a.state === 'downed') {
        if (!a.claimed) {
          markers.push({
            id: `downed_${a.id}`,
            x: a.pos.x,
            z: a.pos.z,
            kind: 'downed',
          });
        }
        continue;
      }

      const dist = Math.hypot(
        a.pos.x - this.playerPos.x,
        a.pos.z - this.playerPos.z,
      );
      if (a.state === 'chasing' || (a.species === 'bear' && dist <= 105)) {
        markers.push({
          id: `predator_${a.id}`,
          x: a.pos.x,
          z: a.pos.z,
          kind: 'predator',
        });
      } else if (a.state === 'attracted') {
        markers.push({
          id: `attracted_${a.id}`,
          x: a.pos.x,
          z: a.pos.z,
          kind: 'attracted',
        });
      } else if (dist <= 105) {
        markers.push({
          id: `animal_${a.id}`,
          x: a.pos.x,
          z: a.pos.z,
          kind: 'animal',
        });
      }
    }

    for (const p of this.poachers) {
      if (!p.alive) continue;
      markers.push({
        id: p.id,
        x: p.pos.x,
        z: p.pos.z,
        kind: 'poacher',
      });
    }

    for (const d of this.creditDrops) {
      markers.push({
        id: d.id,
        x: d.pos.x,
        z: d.pos.z,
        kind: 'loot',
      });
    }

    for (const [id, p] of this.mpPlayers.entries()) {
      if (id === this.mpSelfId || p.location !== 'field') continue;
      markers.push({
        id: `hunter_${id}`,
        x: p.x,
        z: p.z,
        kind: 'hunter',
        color: p.color,
      });
    }

    return {
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      yaw: this.yaw,
      shopX: this.env.outpost.shopPos.x,
      shopZ: this.env.outpost.shopPos.z,
      markers,
    };
  }

  private emitHud(force: boolean): void {
    if (!force && this.disposed) return;

    // Convert yaw (0 = North/-Z, turning left increases yaw, turning right decreases yaw) to compass degrees 0..359
    let headingDeg = Math.round((-this.yaw * 180) / Math.PI) % 360;
    if (headingDeg < 0) headingDeg += 360;

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      mapId: this.mapId,
      timeOfDay: this.timeOfDay,
      score: this.score,
      highScore: this.highScore,
      credits: this.credits,
      upgrades: [...this.upgrades],
      scentMaskRemaining: this.scentMaskRemaining,
      matchAmmoRemaining: this.matchAmmoRemaining,
      hp: Math.round(this.hp),
      maxHp: this.getEffectiveMaxHp(),
      bandages: this.bandages,
      damageFlash: this.damageFlash,
      isKnockedOut: this.isKnockedOut,
      knockoutReason: this.knockoutReason,
      harvests: this.harvests,
      fishCaught: this.fishing.getFishCaught(),
      bag: [...this.bag],
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      timeRemaining: Math.max(0, Math.ceil(this.timeRemaining)),
      weapon: this.weapon,
      weaponName: WEAPON_SPECS[this.weapon].name,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
      isReloading: this.isReloading,
      isScoped: this.isScoped,
      isThirdPerson: this.isThirdPerson,
      isCrouching: this.isCrouching,
      isHoldingBreath: this.isHoldingBreath,
      stamina: this.stamina,
      breathMeter: this.breathMeter,
      rangeMeters: this.rangeMeters,
      hoveredSpecies: this.hoveredSpecies,
      windSpeedMps: this.windSpeedMps,
      windAngleDeg: this.windAngleDeg,
      headingDeg,
      pointerLocked: this.pointerLocked,
      nearbyClaimable: this.findNearbyClaimable(),
      nearbyLoot: this.findNearbyLoot(),
      nearbyInteractable: this.phase === 'playing' ? this.findNearbyInteractable() : null,
      aimedPlaqueIndex: this.aimedPlaqueIndex,
      callCooldown: this.callCooldown,
      compassMarkers: this.computeCompassMarkers(),
      minimap: this.buildMinimapSnapshot(),
      lastHit: this.lastHit,
      fishing: this.fishing.getSnapshot(),
      muted: this.sound.isMuted(),
      sfxEnabled: this.sound.isSfxEnabled(),
      sfxVolume: this.sound.getSfxVolume(),
      musicEnabled: this.sound.isMusicEnabled(),
      musicVolume: this.sound.getMusicVolume(),
      mpRoomCode: this.mpRoomCode,
      mpPlayerCount: this.mpPlayers.size,
      inSafezone:
        this.phase === 'playing' &&
        isInCampSafezone(this.playerPos.x, this.playerPos.z),
    });
  }

  private updateHome(delta: number): void {
    this.lodge.update(this.elapsed);

    const moveForward =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const moveRight =
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);

    const isMoving = moveForward !== 0 || moveRight !== 0;
    const moveSpeed = this.isCrouching ? 2.0 : 3.4;

    if (isMoving) {
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      _v1.set(
        -sinY * moveForward + cosY * moveRight,
        0,
        -cosY * moveForward - sinY * moveRight,
      );
      if (_v1.lengthSq() > 0.001) {
        _v1.normalize().multiplyScalar(moveSpeed * delta);
        this.playerPos.x = THREE.MathUtils.clamp(
          this.playerPos.x + _v1.x,
          this.lodge.bounds.minX,
          this.lodge.bounds.maxX,
        );
        this.playerPos.z = THREE.MathUtils.clamp(
          this.playerPos.z + _v1.z,
          this.lodge.bounds.minZ,
          this.lodge.bounds.maxZ,
        );

        for (const col of this.lodge.colliders) {
          const dx = this.playerPos.x - col.x;
          const dz = this.playerPos.z - col.z;
          const minDist = col.radius + 0.42;
          const dSq = dx * dx + dz * dz;
          if (dSq < minDist * minDist && dSq > 0.0001) {
            const d = Math.sqrt(dSq);
            this.playerPos.x = col.x + (dx / d) * minDist;
            this.playerPos.z = col.z + (dz / d) * minDist;
          }
        }
      }
      if (this.isGrounded) {
        this.walkBob += delta * 6.8;
      } else {
        this.walkBob = THREE.MathUtils.damp(this.walkBob, 0, 6, delta);
      }
    } else {
      this.walkBob = THREE.MathUtils.damp(this.walkBob, 0, 8, delta);
    }

    if (!this.isGrounded) {
      this.velocityY -= 16.0 * delta;
      this.playerPos.y += this.velocityY * delta;
      if (this.playerPos.y > 2.05) {
        this.playerPos.y = 2.05;
        if (this.velocityY > 0) this.velocityY = 0;
      }
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        if (this.velocityY < -2.2) {
          this.sound.playFootstep(false, false);
          this.eyeHeight = Math.max(1.25, this.eyeHeight - 0.12);
        }
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else {
      this.playerPos.y = 0;
    }

    const targetEye = this.isCrouching ? 1.16 : 1.72;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 11, delta);

    const targetCamDist = this.isThirdPerson ? 2.55 : 0;
    this.camDistance = THREE.MathUtils.damp(this.camDistance, targetCamDist, 12, delta);

    const bobY = isMoving && this.isGrounded ? Math.sin(this.walkBob * 2) * 0.025 : 0;
    const anchorX = this.playerPos.x;
    const anchorY = this.playerPos.y + this.eyeHeight + bobY;
    const anchorZ = this.playerPos.z;

    if (this.camDistance > 0.02) {
      const tpRatio = this.camDistance / 2.55;
      const cosP = Math.cos(this.pitch);
      const sinP = Math.sin(this.pitch);
      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);

      const backX = sinY * cosP * this.camDistance;
      const backY = -sinP * this.camDistance;
      const backZ = cosY * cosP * this.camDistance;
      const shoulderRight = 0.42 * tpRatio;
      const camX = THREE.MathUtils.clamp(
        anchorX + backX + cosY * shoulderRight,
        this.lodge.bounds.minX + 0.12,
        this.lodge.bounds.maxX - 0.12,
      );
      const camZ = THREE.MathUtils.clamp(
        anchorZ + backZ - sinY * shoulderRight,
        this.lodge.bounds.minZ + 0.12,
        this.lodge.bounds.maxZ - 0.12,
      );
      const camY = THREE.MathUtils.clamp(anchorY + 0.14 * tpRatio + backY, 0.38, 3.85);
      this.camera.position.set(camX, camY, camZ);
    } else {
      this.camera.position.set(anchorX, anchorY, anchorZ);
    }
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    // Show hunter inside cabin (no weapon in hand in home mode)
    this.rifle.group.visible = false;
    this.crossbow.group.visible = false;
    this.blowgun.group.visible = false;
    this.fishingRod.group.visible = false;
    this.hunter.root.visible = true;
    const isFullThirdPerson = this.camDistance > 0.55;
    const tpRatio = THREE.MathUtils.clamp(this.camDistance / 2.55, 0, 1);
    const fpBackOffset = 0.18 * (1 - tpRatio);
    this.hunter.root.position.set(
      this.playerPos.x + Math.sin(this.yaw) * fpBackOffset,
      this.playerPos.y,
      this.playerPos.z + Math.cos(this.yaw) * fpBackOffset,
    );
    this.hunter.root.rotation.y = this.yaw;
    this.hunter.headGroup.visible = isFullThirdPerson;
    this.hunter.armsPivot.visible = false;
    this.hunter.packGroup.visible = isFullThirdPerson;

    const crouchDrop = this.isCrouching ? 0.24 : 0;
    const strideBob =
      isMoving && this.isGrounded ? Math.abs(Math.sin(this.walkBob)) * 0.04 : 0;
    this.hunter.hipsPivot.position.y = 0.88 - crouchDrop + strideBob;
    this.hunter.torsoPivot.rotation.x = this.isCrouching ? -0.18 : 0.02;

    const crouchLegBias = this.isCrouching ? 0.34 : 0;
    const legSwing = isMoving && this.isGrounded ? Math.sin(this.walkBob) * 0.42 : 0;
    const leftLegTarget = this.isGrounded ? crouchLegBias + legSwing : 0.28;
    const rightLegTarget = this.isGrounded ? crouchLegBias - legSwing : -0.22;
    this.hunter.leftLeg.rotation.x = THREE.MathUtils.damp(
      this.hunter.leftLeg.rotation.x,
      leftLegTarget,
      14,
      delta,
    );
    this.hunter.rightLeg.rotation.x = THREE.MathUtils.damp(
      this.hunter.rightLeg.rotation.x,
      rightLegTarget,
      14,
      delta,
    );

    // Raycast wall plaques in front of player
    this.rangeScanTimer += delta;
    if (this.rangeScanTimer > 0.06) {
      this.rangeScanTimer = 0;
      this.camera.updateMatrixWorld();
      _raycaster.layers.set(2);
      _raycaster.setFromCamera(_ndcCenter, this.camera);
      const hits = _raycaster.intersectObjects(this.lodge.plaqueTargets, false);
      if (hits.length > 0 && hits[0].distance < 6.2) {
        const idx = hits[0].object.userData.plaqueIndex as number;
        this.aimedPlaqueIndex = idx;
      } else {
        this.aimedPlaqueIndex = null;
      }
      this.lodge.setAimedPlaque(this.aimedPlaqueIndex);
    }

    this.hudEmitAccum += delta;
    if (this.hudEmitAccum > 0.07) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  private isWalkablePosition(x: number, z: number): boolean {
    if (this.env.bridges.getDeckHeightAt(x, z) !== null) {
      return true;
    }
    if (isRiverFrozen(this.mapId)) {
      return true;
    }
    return groundHeightAt(x, z) >= WATER_LEVEL - 0.2;
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles = [];
    for (const s of this.stuckWorldProjectiles) {
      this.scene.remove(s);
    }
    this.stuckWorldProjectiles = [];
  }

  private attachStuckProjectile(
    hit: THREE.Intersection,
    mesh: THREE.Group,
    dir: THREE.Vector3,
  ): void {
    const parent = hit.object.parent ?? hit.object;
    parent.updateWorldMatrix(true, false);
    _m1.copy(parent.matrixWorld).invert();
    _localHitPoint.copy(hit.point).applyMatrix4(_m1);
    _localHitNormal.copy(dir).transformDirection(_m1).normalize();
    mesh.position.copy(_localHitPoint);
    _projQuat.setFromUnitVectors(_negZ, _localHitNormal);
    mesh.quaternion.copy(_projQuat);
    parent.add(mesh);
  }

  private updateProjectiles(delta: number): void {
    if (this.projectiles.length === 0) return;

    const animalTargets: THREE.Object3D[] = [];
    const downedTargets: THREE.Object3D[] = [];
    for (const a of this.animals) {
      if (a.state !== 'downed') {
        animalTargets.push(...a.rig.hitTargets);
      } else {
        downedTargets.push(...a.rig.hitTargets);
      }
    }
    const poacherTargets: THREE.Object3D[] = [];
    for (const p of this.poachers) {
      if (p.alive) poacherTargets.push(...p.rig.hitTargets);
    }
    const worldTargets: THREE.Object3D[] = [
      this.terrainMesh,
      ...this.env.raycastBlockers,
    ];

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += delta;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      const prevPos = _v1.copy(p.pos);
      p.vel.y -= p.gravity * delta;
      const nextPos = _v2.copy(prevPos).addScaledVector(p.vel, delta);
      const segVec = _v3.copy(nextPos).sub(prevPos);
      const segLen = segVec.length();

      if (segLen > 0.0001) {
        const dir = segVec.divideScalar(segLen);
        _raycaster.layers.enableAll();
        _raycaster.near = 0;
        _raycaster.far = segLen;
        _raycaster.set(prevPos, dir);

        const animalHits = _raycaster.intersectObjects(animalTargets, false);
        const poacherHits = _raycaster.intersectObjects(poacherTargets, false);
        const downedHits = _raycaster.intersectObjects(downedTargets, false);
        const envHits = _raycaster.intersectObjects(worldTargets, false);
        _raycaster.far = Infinity;

        const closestEnvDist = envHits.length > 0 ? envHits[0].distance : Infinity;
        const closestAnimalDist = animalHits.length > 0 ? animalHits[0].distance : Infinity;
        const closestPoacherDist = poacherHits.length > 0 ? poacherHits[0].distance : Infinity;

        if (closestPoacherDist < closestAnimalDist && closestPoacherDist < closestEnvDist) {
          const hit = poacherHits[0];
          const poacherId = hit.object.userData.poacherId as string;
          const hitZone = (hit.object.userData.hitZone as HitZone) || 'body';
          const poacher = this.poachers.find((x) => x.id === poacherId);
          this.scene.remove(p.mesh);
          if (poacher) {
            const distM = Math.max(1, Math.round(poacher.pos.distanceTo(this.playerPos)));
            const dmg = hitZone === 'head' ? p.vitalDmg : p.bodyDmg;
            this.damagePoacher(poacher, hitZone, dmg, distM, hit.point);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        if (animalHits.length > 0 && animalHits[0].distance < closestEnvDist) {
          const hit = animalHits[0];
          const animalId = hit.object.userData.animalId as string;
          const hitZone = (hit.object.userData.hitZone as HitZone) || 'body';
          const animal = this.animals.find((a) => a.id === animalId);

          const visibleHit = animalHits.find(
            (h) =>
              h.object.userData.animalId === animalId &&
              ((h.object as THREE.Mesh).material as THREE.Material).visible !== false,
          );
          if (visibleHit) {
            this.attachAnimalBulletHole(visibleHit);
            this.attachStuckProjectile(visibleHit, p.mesh, dir);
          } else {
            this.scene.remove(p.mesh);
          }

          if (animal && animal.state !== 'downed') {
            this.shotsHit++;
            const distM = Math.max(1, Math.round(animal.pos.distanceTo(this.playerPos)));
            const dmg =
              hitZone === 'vital' || hitZone === 'head' ? p.vitalDmg : p.bodyDmg;
            this.spawnImpactBurst(hit.point, 0xd97706);

            if (this.isMultiplayerActive()) {
              this.mpClient.send({
                type: 'animal:hit',
                animalId: animal.id,
                hitZone,
                damage: dmg,
                distanceMeters: distM,
                shooterX: this.playerPos.x,
                shooterZ: this.playerPos.z,
              });
              if (animal.hp - dmg > 0) {
                this.sound.playHitConfirm(false);
                this.lastHit = {
                  id: ++this.hitCounter,
                  speciesName: animal.speciesName,
                  hitZone,
                  distanceMeters: distM,
                  scoreAwarded: 25,
                  grade: animal.grade,
                  isKill: false,
                };
                this.score += 25;
                this.awardCredits(10);
                this.hitFeedbackTimer = 2.4;
                this.emitHud(true);
              }
            } else {
              animal.hp -= dmg;
              if (animal.hp <= 0) {
                this.handleAnimalKill(animal, hitZone, distM);
              } else {
                if (animal.species === 'bear') {
                  animal.state = 'chasing';
                  animal.stateTimer = 18;
                } else {
                  animal.state = 'fleeing';
                  animal.stateTimer = 8;
                }
                this.sound.playHitConfirm(false);
                this.lastHit = {
                  id: ++this.hitCounter,
                  speciesName: animal.speciesName,
                  hitZone,
                  distanceMeters: distM,
                  scoreAwarded: 25,
                  grade: animal.grade,
                  isKill: false,
                };
                this.score += 25;
                this.awardCredits(10);
                this.hitFeedbackTimer = 2.4;
                this.emitHud(true);
              }
            }
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        if (downedHits.length > 0 && downedHits[0].distance < closestEnvDist) {
          const visibleDowned = downedHits.find(
            (h) =>
              ((h.object as THREE.Mesh).material as THREE.Material).visible !== false,
          );
          if (visibleDowned) {
            this.spawnImpactBurst(visibleDowned.point, 0x8a3028);
            this.attachAnimalBulletHole(visibleDowned);
            this.attachStuckProjectile(visibleDowned, p.mesh, dir);
          } else {
            this.scene.remove(p.mesh);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        if (envHits.length > 0) {
          const envHit = envHits[0];
          const surfaceKind = envHit.object.userData.surfaceKind as
            | BulletSurfaceKind
            | 'foliage'
            | undefined;
          if (surfaceKind === 'foliage') {
            this.spawnImpactBurst(envHit.point, 0x3d552c);
          } else {
            const holeKind: BulletSurfaceKind =
              surfaceKind === 'wood'
                ? 'wood'
                : surfaceKind === 'stone'
                  ? 'stone'
                  : 'earth';
            const burstColor =
              holeKind === 'wood'
                ? 0x9c6e3b
                : holeKind === 'stone'
                  ? 0x9e9a92
                  : 0x7d6b52;
            this.spawnImpactBurst(envHit.point, burstColor);
            this.computeWorldHitNormal(envHit, _hitNormal);
            this.bulletHoles.spawnWorldHole(envHit.point, _hitNormal, holeKind, 0.72);
          }

          if (surfaceKind === 'stone' || surfaceKind === 'foliage') {
            this.scene.remove(p.mesh);
          } else {
            p.mesh.position.copy(envHit.point);
            _projQuat.setFromUnitVectors(_negZ, dir);
            p.mesh.quaternion.copy(_projQuat);
            if (this.stuckWorldProjectiles.length >= 40) {
              const old = this.stuckWorldProjectiles.shift();
              if (old) this.scene.remove(old);
            }
            this.stuckWorldProjectiles.push(p.mesh);
          }
          this.projectiles.splice(i, 1);
          continue;
        }

        p.pos.copy(nextPos);
        p.mesh.position.copy(nextPos);
        _projQuat.setFromUnitVectors(_negZ, dir);
        p.mesh.quaternion.copy(_projQuat);
      } else {
        p.pos.copy(nextPos);
        p.mesh.position.copy(nextPos);
      }
    }
  }

  // =========================
  // Multiplayer Public API
  // =========================
  public isMultiplayerAvailable(): boolean {
    return this.mpClient.isAvailable();
  }

  public isMultiplayerActive(): boolean {
    return this.mpStatus === 'connected' && this.mpRoomCode !== null;
  }

  public async fetchMultiplayerRooms(): Promise<RoomSummary[]> {
    return this.mpClient.fetchRooms();
  }

  public setPlayerName(name: string): void {
    const clean = name.trim().slice(0, 20) || 'Hunter';
    this.mpPlayerName = clean;
    try {
      localStorage.setItem('timberline_hunter_name_v1', clean);
    } catch {
      // ignore
    }
    this.emitMultiplayer();
  }

  public joinMultiplayerRoom(
    roomCode: string,
    name: string,
    create = false,
  ): void {
    this.setPlayerName(name);
    this.mpError = null;
    this.mpClient.joinRoom({
      type: 'room:join',
      roomCode: create ? '' : roomCode.trim().toUpperCase(),
      name: this.mpPlayerName,
      create,
      timeOfDay: this.timeOfDay,
      mapId: this.mapId,
    });
  }

  public leaveMultiplayerRoom(): void {
    this.mpClient.leaveRoom();
    this.clearMultiplayerState();
    this.clearAllWildlife();
    this.populateWildlife();
    this.emitMultiplayer();
    this.emitHud(true);
  }

  public sendChatMessage(text: string): void {
    const clean = text.trim().slice(0, 160);
    if (!clean || !this.isMultiplayerActive()) return;
    this.mpClient.send({ type: 'chat:send', text: clean });
  }

  private emitMultiplayer(): void {
    this.onMultiplayerUpdate?.({
      status: this.mpStatus,
      roomCode: this.mpRoomCode,
      selfId: this.mpSelfId,
      playerName: this.mpPlayerName,
      players: Array.from(this.mpPlayers.values()),
      chat: [...this.mpChat],
      error: this.mpError,
    });
  }

  private clearMultiplayerState(): void {
    this.mpRoomCode = null;
    this.mpSelfId = null;
    this.mpPlayers.clear();
    this.mpChat = [];
    for (const v of this.remoteHunters.values()) {
      disposeRemoteHunterVisual(v, this.scene);
    }
    this.remoteHunters.clear();
  }

  private getLocalNetLocation(): PlayerLocation {
    if (this.phase === 'home') return 'lodge';
    if (this.phase === 'title') return 'title';
    return 'field';
  }

  private tickMultiplayerSync(
    delta: number,
    isMoving: boolean,
    isSprinting: boolean,
  ): void {
    if (!this.isMultiplayerActive()) return;
    this.mpLastMoving = isMoving;
    this.mpLastSprinting = isSprinting;
    this.mpStateSendAccum += delta;
    if (this.mpStateSendAccum >= 0.08) {
      this.mpStateSendAccum = 0;
      this.sendMultiplayerPlayerState(false);
    }
  }

  private sendMultiplayerPlayerState(force: boolean): void {
    if (!this.isMultiplayerActive() && !force) return;
    const loc = this.getLocalNetLocation();
    const px = Number(this.playerPos.x.toFixed(2));
    const py = Number(this.playerPos.y.toFixed(2));
    const pz = Number(this.playerPos.z.toFixed(2));
    const pyaw = Number(this.yaw.toFixed(3));
    const ppitch = Number(this.pitch.toFixed(3));
    const fishCaught = this.fishing.getFishCaught();

    this.mpClient.send({
      type: 'player:state',
      location: loc,
      x: px,
      y: py,
      z: pz,
      yaw: pyaw,
      pitch: ppitch,
      weapon: this.weapon,
      isCrouching: this.isCrouching,
      isMoving: this.mpLastMoving,
      isSprinting: this.mpLastSprinting,
      isGrounded: this.isGrounded,
      score: this.score,
      harvests: this.harvests,
      fishCaught,
    });

    if (this.mpSelfId) {
      const prev = this.mpPlayers.get(this.mpSelfId);
      if (prev) {
        const uiChanged =
          prev.location !== loc ||
          prev.weapon !== this.weapon ||
          prev.score !== this.score ||
          prev.harvests !== this.harvests ||
          prev.fishCaught !== fishCaught;
        prev.location = loc;
        prev.x = px;
        prev.y = py;
        prev.z = pz;
        prev.yaw = pyaw;
        prev.pitch = ppitch;
        prev.weapon = this.weapon;
        prev.isCrouching = this.isCrouching;
        prev.isMoving = this.mpLastMoving;
        prev.isSprinting = this.mpLastSprinting;
        prev.isGrounded = this.isGrounded;
        prev.score = this.score;
        prev.harvests = this.harvests;
        prev.fishCaught = fishCaught;
        if (uiChanged) {
          this.emitMultiplayer();
        }
      }
    }
  }

  private updateRemoteHunters(delta: number): void {
    const loc = this.getLocalNetLocation();
    for (const v of this.remoteHunters.values()) {
      updateRemoteHunterVisual(v, delta, loc, this.camera.position);
    }
  }

  private upsertRemoteHunter(p: RemotePlayerState): boolean {
    if (p.id === this.mpSelfId) return false;
    const prev = this.mpPlayers.get(p.id);
    const uiChanged =
      !prev ||
      prev.name !== p.name ||
      prev.color !== p.color ||
      prev.location !== p.location ||
      prev.weapon !== p.weapon ||
      prev.score !== p.score ||
      prev.harvests !== p.harvests ||
      prev.fishCaught !== p.fishCaught;
    this.mpPlayers.set(p.id, { ...p });
    const existing = this.remoteHunters.get(p.id);
    if (existing) {
      existing.state = { ...p };
      existing.targetPos.set(p.x, p.y, p.z);
      if (existing.pos.distanceToSquared(existing.targetPos) > 400) {
        existing.pos.copy(existing.targetPos);
      }
      existing.targetYaw = p.yaw;
      existing.targetPitch = p.pitch;
    } else {
      const visual = createRemoteHunterVisual(p, this.isSoftwareGl);
      this.scene.add(visual.rig.root);
      this.remoteHunters.set(p.id, visual);
    }
    return uiChanged;
  }

  private spawnSyncedAnimalFromServer(snap: SyncedAnimalSnapshot): ActiveAnimal {
    const rig = createAnimalModel(snap.id, snap.species, snap.trophyFactor);
    rig.root.position.set(snap.x, snap.y, snap.z);
    rig.root.rotation.y = snap.yaw;
    rig.root.visible = this.phase !== 'home';
    if (snap.state === 'downed') {
      rig.beaconRing.visible = !snap.claimed;
    }
    this.scene.add(rig.root);

    const active: ActiveAnimal = {
      id: snap.id,
      species: snap.species,
      speciesName: snap.speciesName,
      trophyFactor: snap.trophyFactor,
      grade: snap.grade,
      basePoints: snap.basePoints,
      hp: snap.hp,
      maxHp: snap.maxHp,
      state: snap.state,
      stateTimer: 5,
      rig,
      pos: new THREE.Vector3(snap.x, snap.y, snap.z),
      yaw: snap.yaw,
      targetYaw: snap.yaw,
      speed: snap.speed,
      walkPhase: Math.random() * Math.PI * 2,
      alertness: 0,
      attractTarget: null,
      claimed: snap.claimed,
      despawnTimer: snap.state === 'downed' ? 35 : 0,
      lastTrackDist: 0,
      killedZone: snap.killedZone,
      killedDist: snap.killedDist,
      deathTimer: snap.state === 'downed' ? 1.2 : 0,
      deathSide: snap.deathSide,
      deathStartY: 0.85,
      deathDustSpawned: snap.state === 'downed',
      netTargetPos: new THREE.Vector3(snap.x, snap.y, snap.z),
      attackCooldown: 0,
    };
    this.animals.push(active);
    return active;
  }

  private syncAnimalsFromServer(snaps: SyncedAnimalSnapshot[]): void {
    const seenIds = new Set<string>();
    for (const s of snaps) {
      seenIds.add(s.id);
      const existing = this.animals.find((a) => a.id === s.id);
      if (existing) {
        existing.hp = s.hp;
        existing.speed = s.speed;
        existing.targetYaw = s.yaw;
        existing.claimed = s.claimed;
        if (existing.claimed) {
          existing.rig.beaconRing.visible = false;
        }
        if (existing.netTargetPos) {
          existing.netTargetPos.set(s.x, s.y, s.z);
        } else {
          existing.netTargetPos = new THREE.Vector3(s.x, s.y, s.z);
        }
        if (s.state === 'downed' && existing.state !== 'downed') {
          existing.state = 'downed';
          existing.killedZone = s.killedZone;
          existing.killedDist = s.killedDist;
          existing.deathSide = s.deathSide;
          existing.deathTimer = 0;
          existing.deathStartY = existing.rig.bodyPivot.position.y;
          existing.deathDustSpawned = false;
          existing.rig.beaconRing.visible = !s.claimed;
        } else if (s.state !== 'downed') {
          existing.state = s.state;
        }
      } else {
        this.spawnSyncedAnimalFromServer(s);
      }
    }

    for (let i = this.animals.length - 1; i >= 0; i--) {
      if (!seenIds.has(this.animals[i].id)) {
        this.scene.remove(this.animals[i].rig.root);
        this.animals.splice(i, 1);
      }
    }
  }

  private handleServerMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'room:joined': {
        this.clearMultiplayerState();
        this.mpStatus = 'connected';
        this.mpError = null;
        this.mpRoomCode = msg.roomCode;
        this.mpSelfId = msg.selfId;
        this.mpChat = [...msg.chat];
        this.timeOfDay = msg.timeOfDay;
        this.windSpeedMps = msg.windSpeedMps;
        this.windAngleDeg = msg.windAngleDeg;
        if (msg.mapId && VALID_MAP_IDS.has(msg.mapId) && msg.mapId !== this.mapId) {
          this.rebuildWorldForMap(msg.mapId, false);
          if (this.phase !== 'home' && this.phase !== 'title') {
            this.resetPlayerPosition();
            this.wasInSafezone = true;
          }
        } else {
          this.env.applyTimeOfDay(this.timeOfDay);
        }

        for (const p of msg.players) {
          this.mpPlayers.set(p.id, { ...p });
          if (p.id !== msg.selfId) {
            this.upsertRemoteHunter(p);
          }
        }

        // Replace local herd with server's authoritative herd
        this.clearAllWildlife();
        this.spawnPoachers();
        for (const a of msg.animals) {
          this.spawnSyncedAnimalFromServer(a);
        }

        // Drop straight into the valley if currently on title screen without stealing pointer lock from modal
        if (this.phase === 'title') {
          this.startNewHunt('freehunt', false);
        } else {
          this.sendMultiplayerPlayerState(true);
        }
        this.emitMultiplayer();
        this.emitHud(true);
        break;
      }
      case 'room:error': {
        this.mpError = msg.message;
        this.emitMultiplayer();
        break;
      }
      case 'player:joined': {
        this.mpPlayers.set(msg.player.id, { ...msg.player });
        this.upsertRemoteHunter(msg.player);
        this.emitMultiplayer();
        this.emitHud(true);
        break;
      }
      case 'player:left': {
        this.mpPlayers.delete(msg.playerId);
        const visual = this.remoteHunters.get(msg.playerId);
        if (visual) {
          disposeRemoteHunterVisual(visual, this.scene);
          this.remoteHunters.delete(msg.playerId);
        }
        this.emitMultiplayer();
        this.emitHud(true);
        break;
      }
      case 'player:state': {
        const uiChanged = this.upsertRemoteHunter(msg.player);
        if (uiChanged) {
          this.emitMultiplayer();
        }
        break;
      }
      case 'player:shot': {
        const start = new THREE.Vector3(msg.ox, msg.oy, msg.oz);
        const end = new THREE.Vector3(msg.ex, msg.ey, msg.ez);
        this.spawnTracer(start, end);
        const dist = this.camera.position.distanceTo(start);
        this.sound.playRemoteShot(dist, msg.weapon === 'rifle');
        const shooterVisual = this.remoteHunters.get(msg.playerId);
        if (shooterVisual && msg.weapon === 'rifle') {
          shooterVisual.muzzleFlashTimer = 0.09;
        }
        break;
      }
      case 'player:call': {
        const dist = this.camera.position.distanceTo(
          new THREE.Vector3(msg.x, this.playerPos.y, msg.z),
        );
        if (dist < 110) {
          this.sound.playElkCall();
        }
        break;
      }
      case 'animals:sync': {
        this.syncAnimalsFromServer(msg.animals);
        break;
      }
      case 'animal:spawned': {
        if (!this.animals.some((a) => a.id === msg.animal.id)) {
          this.spawnSyncedAnimalFromServer(msg.animal);
        }
        break;
      }
      case 'animal:removed': {
        const idx = this.animals.findIndex((a) => a.id === msg.animalId);
        if (idx !== -1) {
          this.scene.remove(this.animals[idx].rig.root);
          this.animals.splice(idx, 1);
        }
        break;
      }
      case 'animal:hit': {
        const a = this.animals.find((item) => item.id === msg.animalId);
        if (a && a.state !== 'downed') {
          a.hp = msg.hp;
          a.state = msg.state;
        }
        break;
      }
      case 'animal:killed': {
        const a = this.animals.find((item) => item.id === msg.animalId);
        if (!a) break;
        const alreadyDowned = a.state === 'downed';
        a.state = 'downed';
        a.hp = 0;
        a.killedZone = msg.hitZone;
        a.killedDist = msg.distanceMeters;
        a.deathSide = msg.deathSide;
        a.despawnTimer = 45;
        if (!alreadyDowned) {
          a.deathTimer = 0;
          a.deathStartY = a.rig.bodyPivot.position.y;
          a.deathDustSpawned = false;
          a.rig.beaconRing.visible = true;
          (a.rig.beaconRing.material as THREE.MeshBasicMaterial).opacity = 0;
        }
        if (msg.killerId === this.mpSelfId) {
          this.harvests++;
          this.score += msg.scoreAwarded;
          this.awardCredits(Math.max(25, Math.round(msg.scoreAwarded * 0.45)));
          this.saveHighScoreIfBeaten();
          const record: TrophyRecord = {
            id: a.id,
            species: a.species,
            speciesName: a.speciesName,
            grade: msg.grade,
            trophyFactor: a.trophyFactor,
            hitZone: msg.hitZone,
            distanceMeters: msg.distanceMeters,
            score: msg.scoreAwarded,
            claimedBonus: false,
            timestamp: Date.now(),
          };
          this.trophies = [record, ...this.trophies].slice(0, 30);
          this.persistTrophies();
          this.onTrophyAdded([...this.trophies]);

          const peltPrice = Math.max(45, Math.round(msg.scoreAwarded * 0.34));
          this.bag = [
            {
              id: `pelt_${a.id}`,
              kind: 'game' as const,
              name: `${a.speciesName} Pelt`,
              detail: `${msg.hitZone} shot · ${msg.distanceMeters} m`,
              grade: msg.grade,
              sellPrice: peltPrice,
              timestamp: Date.now(),
            },
            ...this.bag,
          ].slice(0, 40);
          this.persistEconomy();

          this.lastHit = {
            id: ++this.hitCounter,
            speciesName: a.speciesName,
            hitZone: msg.hitZone,
            distanceMeters: msg.distanceMeters,
            scoreAwarded: msg.scoreAwarded,
            grade: msg.grade,
            isKill: true,
          };
          this.hitFeedbackTimer = 3.5;
          this.sound.playHitConfirm(true);
          this.emitHud(true);
        }
        break;
      }
      case 'animal:claimed': {
        const a = this.animals.find((item) => item.id === msg.animalId);
        if (a) {
          a.claimed = true;
          a.rig.beaconRing.visible = false;
          a.despawnTimer = 1.4;
        }
        break;
      }
      case 'room:tod': {
        this.timeOfDay = msg.timeOfDay;
        this.env.applyTimeOfDay(msg.timeOfDay);
        this.emitHud(true);
        break;
      }
      case 'room:map': {
        if (VALID_MAP_IDS.has(msg.mapId)) {
          this.rebuildWorldForMap(msg.mapId, true);
          this.clearAnimalsOnly();
          for (const a of msg.animals) {
            this.spawnSyncedAnimalFromServer(a);
          }
          this.sendMultiplayerPlayerState(true);
          this.emitHud(true);
        }
        break;
      }
      case 'player:damaged': {
        if (msg.targetId === this.mpSelfId) {
          this.applyPlayerDamage(msg.damage);
        }
        break;
      }
      case 'chat:message': {
        if (!this.mpChat.some((c) => c.id === msg.entry.id)) {
          this.mpChat = [...this.mpChat.slice(-39), msg.entry];
          this.emitMultiplayer();
        }
        break;
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.mpClient.dispose();
    this.clearMultiplayerState();

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener(
      'pointerlockchange',
      this.handlePointerLockChangeBound,
    );

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('wheel', this.handleWheelBound);
    dom.removeEventListener('contextmenu', this.handleContextMenuBound);

    if (document.pointerLockElement === dom) {
      document.exitPointerLock();
    }

    this.clearProjectiles();
    this.bulletHoles.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}

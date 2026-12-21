import { useCallback, useEffect, useRef, useState } from 'react';
import { HomeHud } from './components/HomeHud';
import { HuntingHud } from './components/HuntingHud';
import { MultiplayerModal } from './components/MultiplayerModal';
import { OutpostModals } from './components/OutpostModals';
import { OverlayModals } from './components/OverlayModals';
import { SaveFilesModal } from './components/SaveFilesModal';
import { SettingsModal } from './components/SettingsModal';
import { HuntingEngine } from './game/HuntingEngine';
import { MultiplayerSnapshot, RoomSummary } from './game/multiplayerTypes';
import {
  ConsumableId,
  GameMode,
  HudSnapshot,
  MapId,
  MountedSlot,
  NpcDialogueData,
  SaveSlotEntry,
  TimeOfDay,
  TrophyRecord,
  UpgradeId,
  WeaponId,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'expedition',
  mapId: 'timberline',
  timeOfDay: 'dawn',
  score: 0,
  highScore: 0,
  credits: 250,
  upgrades: [],
  scentMaskRemaining: 0,
  matchAmmoRemaining: 0,
  hp: 50,
  maxHp: 50,
  bandages: 1,
  damageFlash: 0,
  isKnockedOut: false,
  knockoutReason: null,
  harvests: 0,
  fishCaught: 0,
  bag: [],
  shotsFired: 0,
  shotsHit: 0,
  timeRemaining: 180,
  weapon: 'rifle',
  weaponName: 'Bolt Rifle',
  ammo: 4,
  maxAmmo: 4,
  isReloading: false,
  isScoped: false,
  isThirdPerson: false,
  isCrouching: false,
  isHoldingBreath: false,
  stamina: 1,
  breathMeter: 1,
  rangeMeters: null,
  hoveredSpecies: null,
  windSpeedMps: 2.4,
  windAngleDeg: 42,
  headingDeg: 0,
  pointerLocked: false,
  nearbyClaimable: null,
  nearbyLoot: null,
  nearbyInteractable: null,
  aimedPlaqueIndex: null,
  callCooldown: 0,
  compassMarkers: [],
  minimap: {
    playerX: 26,
    playerZ: 16,
    yaw: 1.12,
    shopX: 22,
    shopZ: 8.2,
    markers: [],
  },
  lastHit: null,
  fishing: {
    phase: 'idle',
    canCast: false,
    progress: 0,
    tension: 0,
    isThrashing: false,
    hookedFishName: null,
    lastCatch: null,
  },
  muted: false,
  sfxEnabled: true,
  sfxVolume: 0.8,
  musicEnabled: true,
  musicVolume: 0.55,
  mpRoomCode: null,
  mpPlayerCount: 0,
  inSafezone: true,
};

const INITIAL_MP: MultiplayerSnapshot = {
  status: 'offline',
  roomCode: null,
  selfId: null,
  playerName: 'Hunter',
  players: [],
  chat: [],
  error: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HuntingEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [trophies, setTrophies] = useState<TrophyRecord[]>([]);
  const [mounts, setMounts] = useState<MountedSlot[]>([]);
  const [activePlaqueSlot, setActivePlaqueSlot] = useState<number | null>(null);
  const [showLedger, setShowLedger] = useState(false);
  const [showHtmlCode, setShowHtmlCode] = useState(false);
  const [showSaveFiles, setShowSaveFiles] = useState(false);
  const [showMultiplayer, setShowMultiplayer] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [mp, setMp] = useState<MultiplayerSnapshot>(INITIAL_MP);
  const [saveSlots, setSaveSlots] = useState<SaveSlotEntry[]>([]);
  const [saveStatus, setSaveStatus] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [showShop, setShowShop] = useState(false);
  const [npcDialogue, setNpcDialogue] = useState<NpcDialogueData | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: HuntingEngine | null = null;
    try {
      engine = new HuntingEngine(
        container,
        (nextHud) => setHud(nextHud),
        (nextTrophies) => setTrophies(nextTrophies),
        (nextMounts) => setMounts(nextMounts),
        (slotIdx) => setActivePlaqueSlot(slotIdx),
        () => {
          setNpcDialogue(null);
          setShowLedger(false);
          setShowHtmlCode(false);
          setShowSettings(false);
          setShowShop(true);
        },
        (dialogue) => {
          setShowShop(false);
          setShowLedger(false);
          setShowHtmlCode(false);
          setShowMultiplayer(false);
          setShowSettings(false);
          setNpcDialogue(dialogue);
        },
        (nextMp) => setMp(nextMp),
      );
      engineRef.current = engine;
    } catch {
      setContextLost(true);
      return;
    }

    const canvas = container.querySelector('canvas');
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    if (canvas) {
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);
    }

    return () => {
      if (canvas) {
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
      }
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartHunt = useCallback((mode: GameMode) => {
    setShowLedger(false);
    setShowHtmlCode(false);
    setShowSaveFiles(false);
    setShowMultiplayer(false);
    setShowSettings(false);
    setShowShop(false);
    setNpcDialogue(null);
    setActivePlaqueSlot(null);
    engineRef.current?.startNewHunt(mode);
  }, []);

  const handleEnterHome = useCallback(() => {
    setShowLedger(false);
    setShowHtmlCode(false);
    setShowSaveFiles(false);
    setShowMultiplayer(false);
    setShowSettings(false);
    setShowShop(false);
    setNpcDialogue(null);
    setActivePlaqueSlot(null);
    engineRef.current?.enterHomeMode();
  }, []);

  const handleResume = useCallback(() => {
    setShowLedger(false);
    setShowHtmlCode(false);
    setShowSaveFiles(false);
    setShowMultiplayer(false);
    setShowSettings(false);
    setShowShop(false);
    setNpcDialogue(null);
    engineRef.current?.resumeGame();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setShowLedger(false);
    setShowHtmlCode(false);
    setShowSaveFiles(false);
    setShowMultiplayer(false);
    setShowSettings(false);
    setShowShop(false);
    setNpcDialogue(null);
    setActivePlaqueSlot(null);
    engineRef.current?.returnToTitle();
  }, []);

  const handleSetTimeOfDay = useCallback((tod: TimeOfDay) => {
    engineRef.current?.setTimeOfDay(tod);
  }, []);

  const handleSetMap = useCallback((mapId: MapId) => {
    engineRef.current?.setMap(mapId);
  }, []);

  const handleSwitchWeapon = useCallback((weapon: WeaponId) => {
    engineRef.current?.switchWeapon(weapon);
  }, []);

  const handleToggleScope = useCallback(() => {
    engineRef.current?.toggleScope();
  }, []);

  const handleToggleCrouch = useCallback(() => {
    engineRef.current?.toggleCrouch();
  }, []);

  const handleToggleThirdPerson = useCallback(() => {
    engineRef.current?.toggleThirdPerson();
  }, []);

  const handleReload = useCallback(() => {
    engineRef.current?.triggerReload();
  }, []);

  const handleElkCall = useCallback(() => {
    engineRef.current?.triggerElkCall();
  }, []);

  const handleClaimTrophy = useCallback(() => {
    engineRef.current?.claimNearbyTrophy();
  }, []);

  const handleUseBandage = useCallback(() => {
    engineRef.current?.useBandage();
  }, []);

  const handleRespawnAtCamp = useCallback(() => {
    engineRef.current?.respawnAtCamp();
  }, []);

  const handleLootCredits = useCallback(() => {
    engineRef.current?.lootNearbyCredits();
  }, []);

  const handleToggleMute = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setMuted(!hud.muted);
  }, [hud.muted]);

  const handleOpenSettings = useCallback(() => {
    if (hud.phase === 'playing') {
      engineRef.current?.pauseGame();
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setActivePlaqueSlot(null);
    setShowLedger(false);
    setShowHtmlCode(false);
    setShowSaveFiles(false);
    setShowMultiplayer(false);
    setShowShop(false);
    setNpcDialogue(null);
    setShowSettings(true);
  }, [hud.phase]);

  const handleCloseSettings = useCallback(() => {
    setShowSettings(false);
  }, []);

  const handleSetSfxEnabled = useCallback((enabled: boolean) => {
    engineRef.current?.setSfxEnabled(enabled);
  }, []);

  const handleSetSfxVolume = useCallback((volume: number) => {
    engineRef.current?.setSfxVolume(volume);
  }, []);

  const handleSetMusicEnabled = useCallback((enabled: boolean) => {
    engineRef.current?.setMusicEnabled(enabled);
  }, []);

  const handleSetMusicVolume = useCallback((volume: number) => {
    engineRef.current?.setMusicVolume(volume);
  }, []);

  const handleTestSfx = useCallback(() => {
    engineRef.current?.playTestSfx();
  }, []);

  const handleResetAudio = useCallback(() => {
    engineRef.current?.resetAudioSettings();
  }, []);

  const handleOpenLedger = useCallback(() => {
    if (hud.phase === 'playing') {
      engineRef.current?.pauseGame();
    }
    setActivePlaqueSlot(null);
    setShowHtmlCode(false);
    setShowSettings(false);
    setShowLedger(true);
  }, [hud.phase]);

  const handleCloseLedger = useCallback(() => {
    setShowLedger(false);
  }, []);

  const handleOpenHtmlCode = useCallback(() => {
    if (hud.phase === 'playing') {
      engineRef.current?.pauseGame();
    }
    setActivePlaqueSlot(null);
    setShowLedger(false);
    setShowSettings(false);
    setShowHtmlCode(true);
  }, [hud.phase]);

  const handleCloseHtmlCode = useCallback(() => {
    setShowHtmlCode(false);
  }, []);

  const handleOpenSaveFiles = useCallback(() => {
    if (hud.phase === 'playing') {
      engineRef.current?.pauseGame();
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setActivePlaqueSlot(null);
    setShowLedger(false);
    setShowHtmlCode(false);
    setShowMultiplayer(false);
    setShowSettings(false);
    setSaveStatus(null);
    setSaveSlots(engineRef.current?.getSaveSlots() ?? []);
    setShowSaveFiles(true);
  }, [hud.phase]);

  const handleOpenMultiplayer = useCallback(() => {
    if (hud.phase === 'playing') {
      engineRef.current?.pauseGame();
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setActivePlaqueSlot(null);
    setShowLedger(false);
    setShowHtmlCode(false);
    setShowSaveFiles(false);
    setShowSettings(false);
    setShowShop(false);
    setNpcDialogue(null);
    setShowMultiplayer(true);
  }, [hud.phase]);

  const handleCloseMultiplayer = useCallback(() => {
    setShowMultiplayer(false);
  }, []);

  const handleFetchRooms = useCallback(async (): Promise<RoomSummary[]> => {
    return (await engineRef.current?.fetchMultiplayerRooms()) ?? [];
  }, []);

  const handleJoinRoom = useCallback(
    (roomCode: string, name: string, create = false) => {
      engineRef.current?.joinMultiplayerRoom(roomCode, name, create);
    },
    [],
  );

  const handleLeaveRoom = useCallback(() => {
    engineRef.current?.leaveMultiplayerRoom();
  }, []);

  const handleSendChat = useCallback((text: string) => {
    engineRef.current?.sendChatMessage(text);
  }, []);

  const handleCloseSaveFiles = useCallback(() => {
    setShowSaveFiles(false);
  }, []);

  const handleSaveSlot = useCallback((slotIndex: number, customName: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const next = eng.saveToSlot(slotIndex, customName);
    setSaveSlots(next);
    setSaveStatus({
      kind: 'ok',
      text: `Saved progress to Slot ${slotIndex + 1}.`,
    });
  }, []);

  const handleLoadSlot = useCallback((slotIndex: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const res = eng.loadFromSlot(slotIndex);
    if (res.ok) {
      setShowSaveFiles(false);
      setShowLedger(false);
      setShowHtmlCode(false);
      setShowShop(false);
      setNpcDialogue(null);
      setActivePlaqueSlot(null);
      setSaveStatus(null);
    } else {
      setSaveStatus({ kind: 'err', text: res.error });
    }
  }, []);

  const handleDeleteSlot = useCallback((slotIndex: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    setSaveSlots(eng.deleteSaveSlot(slotIndex));
    setSaveStatus({
      kind: 'ok',
      text: `Cleared Save Slot ${slotIndex + 1}.`,
    });
  }, []);

  const triggerJsonDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCurrentSave = useCallback((customName: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const json = eng.exportCurrentSaveJson(customName);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerJsonDownload(`timberline-save-${stamp}.json`, json);
    setSaveStatus({
      kind: 'ok',
      text: 'Downloaded current savefile (.json).',
    });
  }, []);

  const handleExportSlotSave = useCallback((slotIndex: number) => {
    const eng = engineRef.current;
    if (!eng) return;
    const json = eng.exportSlotJson(slotIndex);
    if (!json) {
      setSaveStatus({
        kind: 'err',
        text: `Save Slot ${slotIndex + 1} is empty.`,
      });
      return;
    }
    triggerJsonDownload(`timberline-slot-${slotIndex + 1}.json`, json);
    setSaveStatus({
      kind: 'ok',
      text: `Downloaded Slot ${slotIndex + 1} savefile (.json).`,
    });
  }, []);

  const handleImportSaveFile = useCallback((jsonText: string) => {
    const eng = engineRef.current;
    if (!eng) return;
    const res = eng.importSaveJson(jsonText);
    if (res.ok) {
      setShowSaveFiles(false);
      setShowLedger(false);
      setShowHtmlCode(false);
      setShowShop(false);
      setNpcDialogue(null);
      setActivePlaqueSlot(null);
      setSaveStatus(null);
    } else {
      setSaveStatus({ kind: 'err', text: res.error });
    }
  }, []);

  const handleClearTrophies = useCallback(() => {
    engineRef.current?.clearTrophies();
  }, []);

  const handleMountTrophy = useCallback(
    (slotIndex: number, trophy: TrophyRecord) => {
      engineRef.current?.mountTrophyOnSlot(slotIndex, trophy);
    },
    [],
  );

  const handleDismountSlot = useCallback((slotIndex: number) => {
    engineRef.current?.dismountSlot(slotIndex);
  }, []);

  const handleOpenPlaquePicker = useCallback((slotIndex: number) => {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setActivePlaqueSlot(slotIndex);
  }, []);

  const handleClosePlaquePicker = useCallback(() => {
    setActivePlaqueSlot(null);
  }, []);

  const handleInteractNearby = useCallback(() => {
    engineRef.current?.interactNearby();
  }, []);

  const handleFishingAction = useCallback(() => {
    engineRef.current?.triggerFishingAction();
  }, []);

  const handleCancelFishing = useCallback(() => {
    engineRef.current?.cancelFishing();
  }, []);

  const handleCloseShop = useCallback(() => {
    setShowShop(false);
    engineRef.current?.resumeGame();
  }, []);

  const handleBuyUpgrade = useCallback((id: UpgradeId) => {
    engineRef.current?.buyUpgrade(id);
  }, []);

  const handleSellUpgrade = useCallback((id: UpgradeId) => {
    engineRef.current?.sellUpgrade(id);
  }, []);

  const handleBuyConsumable = useCallback((id: ConsumableId) => {
    engineRef.current?.buyConsumable(id);
  }, []);

  const handleSellBagItem = useCallback((id: string) => {
    engineRef.current?.sellBagItem(id);
  }, []);

  const handleSellAllBag = useCallback(() => {
    engineRef.current?.sellAllBagItems();
  }, []);

  const handleOpenShopFromPause = useCallback(() => {
    engineRef.current?.openShopModal();
  }, []);

  const handleCloseDialogue = useCallback(() => {
    setNpcDialogue(null);
    engineRef.current?.resumeGame();
  }, []);

  const handleOpenShopFromNpc = useCallback(() => {
    setNpcDialogue(null);
    setShowShop(true);
  }, []);

  const handleRefreshScoutIntel = useCallback(() => {
    const d = engineRef.current?.getNpcDialogue('maeve');
    if (d) setNpcDialogue(d);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0e120f]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        className="fixed inset-0 w-full h-full"
        aria-label="3D Wilderness Hunting Viewport"
      />

      <div
        className="fixed top-1 left-4 z-50 pointer-events-none select-none text-[10px] leading-none font-medium tracking-wide text-gray-300/50"
        aria-label="Game version"
      >
        Timberline 2.0
      </div>

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e120f] p-6 text-center">
          <div className="max-w-md border border-white/15 bg-[#111512] p-6">
            <h2
              className="text-xl font-bold text-[#f4f1ea] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              3D Viewport Unavailable
            </h2>
            <p className="text-sm text-[#94a39b]">
              WebGL rendering context was interrupted or is disabled in this browser.
            </p>
          </div>
        </div>
      )}

      <HuntingHud
        hud={hud}
        onToggleScope={handleToggleScope}
        onToggleCrouch={handleToggleCrouch}
        onToggleThirdPerson={handleToggleThirdPerson}
        onReload={handleReload}
        onElkCall={handleElkCall}
        onClaimTrophy={handleClaimTrophy}
        onSetTimeOfDay={handleSetTimeOfDay}
        onSwitchWeapon={handleSwitchWeapon}
        onToggleMute={handleToggleMute}
        onOpenSettings={handleOpenSettings}
        onPause={handlePause}
        onOpenTrophies={handleOpenLedger}
        onGoHome={handleEnterHome}
        onInteractNearby={handleInteractNearby}
        onFishingAction={handleFishingAction}
        onCancelFishing={handleCancelFishing}
        onOpenMultiplayer={handleOpenMultiplayer}
        onUseBandage={handleUseBandage}
        onRespawnAtCamp={handleRespawnAtCamp}
        onLootCredits={handleLootCredits}
      />

      <HomeHud
        hud={hud}
        trophies={trophies}
        mounts={mounts}
        activePlaqueSlot={activePlaqueSlot}
        onClosePlaquePicker={handleClosePlaquePicker}
        onOpenPlaquePicker={handleOpenPlaquePicker}
        onMountTrophy={handleMountTrophy}
        onDismountSlot={handleDismountSlot}
        onToggleCrouch={handleToggleCrouch}
        onToggleThirdPerson={handleToggleThirdPerson}
        onToggleMute={handleToggleMute}
        onOpenSettings={handleOpenSettings}
        onOpenTrophies={handleOpenLedger}
        onOpenSaveFiles={handleOpenSaveFiles}
        onOpenMultiplayer={handleOpenMultiplayer}
        onStartHunt={handleStartHunt}
        onReturnToTitle={handleReturnToTitle}
      />

      <OverlayModals
        hud={hud}
        trophies={trophies}
        mountedCount={mounts.length}
        showLedger={showLedger}
        showHtmlCode={showHtmlCode}
        showSaveFiles={showSaveFiles}
        showMultiplayer={showMultiplayer}
        showSettings={showSettings}
        suppressPause={showShop || npcDialogue !== null}
        onCloseLedger={handleCloseLedger}
        onOpenLedger={handleOpenLedger}
        onOpenHtmlCode={handleOpenHtmlCode}
        onCloseHtmlCode={handleCloseHtmlCode}
        onOpenSaveFiles={handleOpenSaveFiles}
        onOpenMultiplayer={handleOpenMultiplayer}
        onOpenSettings={handleOpenSettings}
        onOpenShop={handleOpenShopFromPause}
        onStartHunt={handleStartHunt}
        onEnterHome={handleEnterHome}
        onResume={handleResume}
        onReturnToTitle={handleReturnToTitle}
        onSetTimeOfDay={handleSetTimeOfDay}
        onSetMap={handleSetMap}
        onClearTrophies={handleClearTrophies}
      />

      <MultiplayerModal
        open={showMultiplayer}
        mp={mp}
        mapId={hud.mapId}
        timeOfDay={hud.timeOfDay}
        onClose={handleCloseMultiplayer}
        onFetchRooms={handleFetchRooms}
        onJoinRoom={handleJoinRoom}
        onLeaveRoom={handleLeaveRoom}
        onSendChat={handleSendChat}
        onSetTimeOfDay={handleSetTimeOfDay}
        onSetMap={handleSetMap}
      />

      <SaveFilesModal
        open={showSaveFiles}
        hud={hud}
        trophyCount={trophies.length}
        mountedCount={mounts.length}
        slots={saveSlots}
        statusMessage={saveStatus}
        onClose={handleCloseSaveFiles}
        onSaveSlot={handleSaveSlot}
        onLoadSlot={handleLoadSlot}
        onDeleteSlot={handleDeleteSlot}
        onExportCurrent={handleExportCurrentSave}
        onExportSlot={handleExportSlotSave}
        onImportFile={handleImportSaveFile}
      />

      <OutpostModals
        hud={hud}
        showShop={showShop}
        npcDialogue={npcDialogue}
        onCloseShop={handleCloseShop}
        onBuyUpgrade={handleBuyUpgrade}
        onSellUpgrade={handleSellUpgrade}
        onBuyConsumable={handleBuyConsumable}
        onSellBagItem={handleSellBagItem}
        onSellAllBag={handleSellAllBag}
        onCloseDialogue={handleCloseDialogue}
        onOpenShopFromNpc={handleOpenShopFromNpc}
        onRefreshScoutIntel={handleRefreshScoutIntel}
        onSetTimeOfDay={handleSetTimeOfDay}
        onUseBandage={handleUseBandage}
      />

      <SettingsModal
        open={showSettings}
        hud={hud}
        onClose={handleCloseSettings}
        onToggleMute={handleToggleMute}
        onSetSfxEnabled={handleSetSfxEnabled}
        onSetSfxVolume={handleSetSfxVolume}
        onSetMusicEnabled={handleSetMusicEnabled}
        onSetMusicVolume={handleSetMusicVolume}
        onTestSfx={handleTestSfx}
        onResetAudio={handleResetAudio}
      />
    </main>
  );
}

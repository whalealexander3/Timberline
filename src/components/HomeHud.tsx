import React, { useEffect, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Compass,
  FolderOpen,
  Frame,
  Home,
  SlidersHorizontal,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GameMode, HudSnapshot, MountedSlot, TrophyRecord } from '../game/types';

interface HomeHudProps {
  hud: HudSnapshot;
  trophies: TrophyRecord[];
  mounts: MountedSlot[];
  activePlaqueSlot: number | null;
  onClosePlaquePicker: () => void;
  onOpenPlaquePicker: (slotIndex: number) => void;
  onMountTrophy: (slotIndex: number, trophy: TrophyRecord) => void;
  onDismountSlot: (slotIndex: number) => void;
  onToggleCrouch: () => void;
  onToggleThirdPerson: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenTrophies: () => void;
  onOpenSaveFiles: () => void;
  onOpenMultiplayer: () => void;
  onStartHunt: (mode: GameMode) => void;
  onReturnToTitle: () => void;
}

const TOTAL_PLAQUES = 8;

const PLAQUE_LOCATIONS = [
  'Hearth Left',
  'Hearth Right',
  'West Wall North',
  'West Wall Center',
  'West Wall South',
  'East Wall North',
  'East Wall Center',
  'East Wall South',
];

export const HomeHud: React.FC<HomeHudProps> = ({
  hud,
  trophies,
  mounts,
  activePlaqueSlot,
  onClosePlaquePicker,
  onOpenPlaquePicker,
  onMountTrophy,
  onDismountSlot,
  onToggleCrouch,
  onToggleThirdPerson,
  onToggleMute,
  onOpenSettings,
  onOpenTrophies,
  onOpenSaveFiles,
  onOpenMultiplayer,
  onStartHunt,
  onReturnToTitle,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud.phase !== 'home') return;
      if (e.code === 'KeyH' && activePlaqueSlot === null) {
        setDockCollapsed((prev) => !prev);
      } else if (e.code === 'Escape' && activePlaqueSlot !== null) {
        onClosePlaquePicker();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase, activePlaqueSlot, onClosePlaquePicker]);

  if (hud.phase !== 'home') return null;

  const aimedMount =
    hud.aimedPlaqueIndex !== null
      ? mounts.find((m) => m.slotIndex === hud.aimedPlaqueIndex) ?? null
      : null;

  const activeSlotMount =
    activePlaqueSlot !== null
      ? mounts.find((m) => m.slotIndex === activePlaqueSlot) ?? null
      : null;

  return (
    <>
      {/* Minimal Center Reticle */}
      {activePlaqueSlot === null && (
        <div
          className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center"
          aria-hidden="true"
        >
          <div
            className={`rounded-full transition-all duration-150 ${
              hud.aimedPlaqueIndex !== null
                ? 'w-3 h-3 border-2 border-[#f59e0b] bg-[#f59e0b]/25'
                : 'w-1.5 h-1.5 bg-[#f4f1ea]/80'
            }`}
          />
        </div>
      )}

      {/* Top HUD Bar */}
      <div className="fixed top-4 left-4 right-4 z-20 pointer-events-none flex items-start justify-between gap-4">
        <div className="bg-[#111512]/88 border border-white/12 px-4 py-2.5 flex items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <Home className="w-4 h-4 text-[#f59e0b]" />
            <div>
              <div className="text-[11px] text-[#94a39b]">Timberline Lodge</div>
              <div className="text-sm font-semibold text-[#f4f1ea] leading-tight">
                Trophy Room
              </div>
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">Mounted</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[#f4f1ea] leading-tight">
              {mounts.length} / {TOTAL_PLAQUES}
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">Harvested</div>
            <div className="font-mono tabular-nums text-base font-semibold text-[#f4f1ea] leading-tight">
              {trophies.length}
            </div>
          </div>
        </div>

        {!hud.pointerLocked && activePlaqueSlot === null && (
          <div className="hidden md:block text-[11px] text-[#d5d8d1] bg-[#111512]/85 px-3 py-1.5 border border-white/10">
            Click cabin to look around · Walk up and aim at any walnut wall plaque to mount trophies
          </div>
        )}
      </div>

      {/* Aimed Wall Plaque Prompt */}
      {hud.aimedPlaqueIndex !== null && activePlaqueSlot === null && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={() => onOpenPlaquePicker(hud.aimedPlaqueIndex!)}
            className="bg-[#111512]/94 hover:bg-[#1b211d] border border-[#f59e0b]/60 px-5 py-3 text-left shadow-xl transition-colors flex items-center gap-4 cursor-pointer"
          >
            <Frame className="w-5 h-5 text-[#f59e0b] shrink-0" />
            <div>
              <div className="text-xs text-[#94a39b] flex items-center gap-2">
                <span>
                  Plaque #{hud.aimedPlaqueIndex + 1} ·{' '}
                  {PLAQUE_LOCATIONS[hud.aimedPlaqueIndex] ?? 'Cabin Wall'}
                </span>
              </div>
              {aimedMount ? (
                <div className="text-sm font-semibold text-[#f4f1ea] mt-0.5">
                  {aimedMount.speciesName} ·{' '}
                  <span className="text-[#f59e0b]">{aimedMount.grade}</span> ·{' '}
                  <span className="font-mono tabular-nums text-xs text-[#c5c9c2]">
                    {aimedMount.distanceMeters} m · +{aimedMount.score}
                  </span>
                </div>
              ) : (
                <div className="text-sm font-semibold text-[#f4f1ea] mt-0.5">
                  Empty Plaque — Mount a Trophy
                </div>
              )}
            </div>
            <span className="ml-2 px-2 py-1 bg-[#d97706] text-[#111512] font-mono text-xs font-semibold whitespace-nowrap">
              {aimedMount ? 'Change [F]' : 'Mount [F]'}
            </span>
          </button>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <div
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-26px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="bg-[#111512]/90 border border-b-0 border-white/15 px-3 py-1 text-[11px] font-medium text-[#c5c9c2] hover:text-[#f4f1ea] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls [H]</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls [H]</span>
            </>
          )}
        </button>

        <div className="bg-[#111512]/90 border border-white/15 px-3 py-2 flex flex-wrap items-center justify-center gap-2 max-w-[94vw]">
          <button
            type="button"
            onClick={onToggleCrouch}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              hud.isCrouching
                ? 'bg-[#2c352e] text-[#f59e0b] border border-[#f59e0b]/40'
                : 'bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29]'
            }`}
          >
            Crouch [C]
          </button>

          <button
            type="button"
            onClick={onToggleThirdPerson}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              hud.isThirdPerson
                ? 'bg-[#2c352e] text-[#f59e0b] border border-[#f59e0b]/40'
                : 'bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29]'
            }`}
          >
            3rd Person [U]
          </button>

          <button
            type="button"
            onClick={onOpenTrophies}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Award className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Trophy Ledger</span>
          </button>

          <button
            type="button"
            onClick={onOpenSaveFiles}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Savefiles</span>
          </button>

          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>{hud.mpRoomCode ? `Room ${hud.mpRoomCode}` : 'Multiplayer'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="p-1.5 bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] shrink-0 transition-colors cursor-pointer"
          >
            {hud.muted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Audio settings"
            title="Audio settings"
            className="p-1.5 bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] shrink-0 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <div className="h-5 w-px bg-white/12 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={() => onStartHunt(hud.mode)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#d97706] hover:bg-[#b45309] text-[#111512] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Back to Valley</span>
          </button>

          <button
            type="button"
            onClick={onReturnToTitle}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>

      {/* Trophy Mounting Picker Modal */}
      {activePlaqueSlot !== null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0e120f]/75">
          <div className="w-full max-w-2xl bg-[#111512] border border-white/15 p-6 md:p-7 shadow-2xl max-h-[84vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <div className="text-xs text-[#f59e0b] font-medium">
                  Plaque #{activePlaqueSlot + 1} ·{' '}
                  {PLAQUE_LOCATIONS[activePlaqueSlot] ?? 'Cabin Wall'}
                </div>
                <h2
                  className="text-2xl font-bold text-[#f4f1ea] mt-0.5"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Mount Harvested Trophy
                </h2>
              </div>
              <button
                type="button"
                onClick={onClosePlaquePicker}
                aria-label="Close plaque picker"
                className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeSlotMount && (
              <div className="mt-4 bg-[#181d19] border border-[#f59e0b]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-[#94a39b]">
                    Currently Mounted Here
                  </div>
                  <div className="text-sm font-semibold text-[#f4f1ea] mt-0.5">
                    {activeSlotMount.speciesName} ·{' '}
                    <span className="text-[#f59e0b]">
                      {activeSlotMount.grade}
                    </span>{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums text-xs text-[#c5c9c2]">
                      {activeSlotMount.distanceMeters} m · +{activeSlotMount.score}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onDismountSlot(activePlaqueSlot);
                    onClosePlaquePicker();
                  }}
                  className="px-3.5 py-1.5 bg-[#2a1f1c] hover:bg-[#3d2924] text-[#fca5a5] border border-[#f87171]/30 text-xs font-medium transition-colors cursor-pointer"
                >
                  Dismount
                </button>
              </div>
            )}

            <div className="overflow-y-auto flex-1 mt-4">
              {trophies.length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-[#94a39b] mb-5">
                    You have not harvested any trophies yet. Head out to any reserve and drop wildlife — from red foxes to bull moose and grizzly bears — to mount them on this walnut plaque.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClosePlaquePicker();
                      onStartHunt(hud.mode);
                    }}
                    className="px-5 py-2.5 bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Go Hunt
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-white/8">
                  {trophies.map((t) => {
                    const existingMount = mounts.find(
                      (m) => m.trophyId === t.id,
                    );
                    const isHere = existingMount?.slotIndex === activePlaqueSlot;

                    return (
                      <div
                        key={`${t.id}_${t.timestamp}`}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#f4f1ea] flex items-center gap-2">
                            <span>{t.speciesName}</span>
                            <span className="text-white/25" aria-hidden="true">
                              ·
                            </span>
                            <span
                              className={
                                t.grade === 'Diamond'
                                  ? 'text-[#38bdf8]'
                                  : t.grade === 'Gold'
                                    ? 'text-[#f59e0b]'
                                    : t.grade === 'Silver'
                                      ? 'text-[#cbd5e1]'
                                      : 'text-[#d97706]'
                              }
                            >
                              {t.grade}
                            </span>
                          </div>
                          <div className="text-xs text-[#94a39b] font-mono tabular-nums mt-0.5">
                            <span className="capitalize">{t.hitZone}</span> ·{' '}
                            {t.distanceMeters} m · +{t.score} pts
                            {existingMount && !isHere && (
                              <span className="text-[#c5c9c2]">
                                {' '}
                                · Mounted on Plaque #{existingMount.slotIndex + 1}
                              </span>
                            )}
                          </div>
                        </div>

                        {isHere ? (
                          <span className="px-3 py-1.5 text-xs font-medium text-[#f59e0b] border border-[#f59e0b]/40 bg-[#1c221e]">
                            Mounted Here
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onMountTrophy(activePlaqueSlot, t);
                              onClosePlaquePicker();
                            }}
                            className="px-4 py-1.5 bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-xs transition-colors cursor-pointer"
                          >
                            {existingMount ? 'Move Here' : 'Mount'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

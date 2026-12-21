import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Heart,
  Home,
  Pause,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Users,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { HudSnapshot, TimeOfDay, WeaponId } from '../game/types';
import { Minimap } from './Minimap';
import { ScopeOverlay } from './ScopeOverlay';

interface HuntingHudProps {
  hud: HudSnapshot;
  onToggleScope: () => void;
  onToggleCrouch: () => void;
  onToggleThirdPerson: () => void;
  onReload: () => void;
  onElkCall: () => void;
  onClaimTrophy: () => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onSwitchWeapon: (weapon: WeaponId) => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onOpenTrophies: () => void;
  onGoHome: () => void;
  onInteractNearby: () => void;
  onFishingAction: () => void;
  onCancelFishing: () => void;
  onOpenMultiplayer: () => void;
  onUseBandage: () => void;
  onRespawnAtCamp: () => void;
  onLootCredits: () => void;
}

const COMPASS_POINTS: { deg: number; label: string }[] = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const HuntingHud: React.FC<HuntingHudProps> = ({
  hud,
  onToggleScope,
  onToggleCrouch,
  onToggleThirdPerson,
  onReload,
  onElkCall,
  onClaimTrophy,
  onSetTimeOfDay,
  onSwitchWeapon,
  onToggleMute,
  onOpenSettings,
  onPause,
  onOpenTrophies,
  onGoHome,
  onInteractNearby,
  onFishingAction,
  onCancelFishing,
  onOpenMultiplayer,
  onUseBandage,
  onRespawnAtCamp,
  onLootCredits,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && hud.phase === 'playing') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase]);

  if (hud.phase !== 'playing') return null;

  const ammoLabel =
    hud.weapon === 'rifle'
      ? 'Rounds'
      : hud.weapon === 'crossbow'
        ? 'Bolts'
        : hud.weapon === 'blowgun'
          ? 'Darts'
          : 'Line';

  const fishingStatusLabel =
    hud.fishing.phase === 'bite'
      ? 'BITE!'
      : hud.fishing.phase === 'reeling'
        ? 'Reeling'
        : hud.fishing.phase === 'waiting'
          ? 'Line Out'
          : hud.fishing.canCast
            ? 'Ready'
            : 'Aim Water';

  const hpPct = hud.maxHp > 0 ? Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100)) : 0;
  const hpColorClass =
    hpPct > 60
      ? 'bg-[#34d399]'
      : hpPct > 30
        ? 'bg-[#f59e0b]'
        : 'bg-[#ef4444]';
  const hpTextClass =
    hpPct > 60
      ? 'text-[#6ee7b7]'
      : hpPct > 30
        ? 'text-[#f59e0b]'
        : 'text-[#f87171]';

  return (
    <>
      {/* Grizzly Swipe Damage Vignette Flash */}
      {hud.damageFlash > 0.01 && (
        <div
          className="fixed inset-0 z-30 pointer-events-none"
          style={{
            opacity: Math.min(0.85, hud.damageFlash),
            background:
              'radial-gradient(circle at center, rgba(220,38,38,0) 42%, rgba(185,28,28,0.68) 100%)',
          }}
          aria-hidden="true"
        />
      )}

      {hud.isScoped && (
        <ScopeOverlay
          weapon={hud.weapon}
          rangeMeters={hud.rangeMeters}
          hoveredSpecies={hud.hoveredSpecies}
          windSpeedMps={hud.windSpeedMps}
          breathMeter={hud.breathMeter}
          isHoldingBreath={hud.isHoldingBreath}
        />
      )}

      <Minimap mapId={hud.mapId} minimap={hud.minimap} isScoped={hud.isScoped} />

      {/* Camp Safezone Indicator above center */}
      {hud.inSafezone && !hud.isKnockedOut && (
        <div
          className="fixed left-1/2 -translate-x-1/2 top-[34%] z-20 pointer-events-none text-center select-none"
          aria-live="polite"
        >
          <div
            className="text-lg sm:text-2xl font-bold tracking-[0.22em] text-[#38bdf8]"
            style={{
              textShadow:
                '0 0 16px rgba(56,189,248,0.9), 0 0 6px rgba(14,165,233,0.75), 0 1px 4px rgba(8,14,22,0.95)',
            }}
          >
            SAFEZONE
          </div>
          <div
            className="text-[11px] font-semibold tracking-[0.14em] text-[#bae6fd] mt-0.5"
            style={{ textShadow: '0 1px 3px rgba(8,14,22,0.95)' }}
          >
            PROTECTED · WEAPONS HOLSTERED
          </div>
        </div>
      )}

      {/* Minimal Hip-Fire Crosshair */}
      {!hud.isScoped && (
        <div
          className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="relative w-7 h-7">
            <div className="absolute left-1/2 top-0 -translate-x-1/2 w-[1.5px] h-2 bg-[#f4f1ea]/80" />
            <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-[1.5px] h-2 bg-[#f4f1ea]/80" />
            <div className="absolute top-1/2 left-0 -translate-y-1/2 h-[1.5px] w-2 bg-[#f4f1ea]/80" />
            <div className="absolute top-1/2 right-0 -translate-y-1/2 h-[1.5px] w-2 bg-[#f4f1ea]/80" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-1 rounded-full bg-[#f59e0b]" />
          </div>
        </div>
      )}

      {/* Top HUD Bar */}
      <div className="fixed top-4 left-4 right-4 z-20 pointer-events-none flex items-start justify-between gap-4">
        {/* Top-Left: HP, Hunt Score & Expedition Timer */}
        <div className="bg-[#111512]/86 border border-white/12 px-4 py-2.5 flex items-center gap-4 text-sm">
          <div className="min-w-[92px]">
            <div className="flex items-center justify-between gap-2 text-[11px] text-[#94a39b]">
              <span className="flex items-center gap-1">
                <Heart className={`w-3 h-3 ${hpTextClass}`} />
                <span>HP</span>
              </span>
              <span className={`font-mono tabular-nums font-semibold ${hpTextClass}`}>
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div className="mt-1 h-2 w-full bg-[#1c231f] border border-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${hpColorClass}`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">Score</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#f4f1ea] leading-tight">
              {hud.score.toLocaleString()}
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">Credits</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#f59e0b] leading-tight">
              ${hud.credits.toLocaleString()}
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">Harvests</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#f4f1ea] leading-tight">
              {hud.harvests}
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">Fish</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#6ee7b7] leading-tight">
              {hud.fishCaught}
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">Pack</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#f4f1ea] leading-tight">
              {hud.bag.length}
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">
              {hud.mode === 'expedition' ? 'Time Left' : 'Mode'}
            </div>
            <div
              className={`font-mono tabular-nums text-lg font-semibold leading-tight ${
                hud.mode === 'expedition' && hud.timeRemaining <= 25
                  ? 'text-[#f59e0b]'
                  : 'text-[#f4f1ea]'
              }`}
            >
              {hud.mode === 'expedition'
                ? formatTimer(hud.timeRemaining)
                : 'Free Hunt'}
            </div>
          </div>
        </div>

        {/* Top-Center: Compass Strip */}
        <div className="hidden md:flex flex-col items-center gap-1.5">
          <div className="relative w-80 h-9 bg-[#111512]/86 border border-white/12 overflow-hidden flex items-center justify-center">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-[#f59e0b]" />
            {COMPASS_POINTS.map((pt) => {
              let diff = pt.deg - hud.headingDeg;
              while (diff > 180) diff -= 360;
              while (diff < -180) diff += 360;
              if (Math.abs(diff) > 78) return null;
              const xPct = 50 + (diff / 78) * 46;
              const isCardinal = pt.label.length === 1;
              return (
                <span
                  key={pt.label}
                  className={`absolute font-mono tabular-nums text-xs -translate-x-1/2 ${
                    isCardinal ? 'text-[#f4f1ea] font-semibold' : 'text-[#94a39b]'
                  }`}
                  style={{ left: `${xPct}%` }}
                >
                  {pt.label}
                </span>
              );
            })}
            {/* Animal / Trophy Direction Ticks */}
            {hud.compassMarkers.map((m) => {
              if (Math.abs(m.angleDeg) > 78) return null;
              const xPct = 50 + (m.angleDeg / 78) * 46;
              return (
                <div
                  key={m.id}
                  className="absolute bottom-0.5 -translate-x-1/2 flex flex-col items-center"
                  style={{ left: `${xPct}%` }}
                >
                  <span
                    className={`w-1.5 h-1.5 rotate-45 ${
                      m.kind === 'downed'
                        ? 'bg-[#f59e0b]'
                        : m.kind === 'shop'
                          ? 'bg-[#38bdf8]'
                          : m.kind === 'hunter'
                            ? ''
                            : 'bg-[#6ee7b7]'
                    }`}
                    style={
                      m.kind === 'hunter'
                        ? { backgroundColor: m.color || '#38bdf8' }
                        : undefined
                    }
                  />
                </div>
              );
            })}
          </div>

          {hud.mpRoomCode && (
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="pointer-events-auto text-[11px] font-mono tabular-nums text-[#e5e2da] bg-[#111512]/88 hover:bg-[#1b211d] px-2.5 py-0.5 border border-white/12 flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3 h-3 text-[#f59e0b]" />
              <span>
                {hud.mpRoomCode} · {hud.mpPlayerCount}/8 Hunters
              </span>
            </button>
          )}

          {!hud.pointerLocked && (
            <div className="text-[11px] text-[#d5d8d1] bg-[#111512]/80 px-2.5 py-0.5 border border-white/10">
              Click ground to lock aim, or drag to look · Right-click to scope
            </div>
          )}
        </div>

        {/* Top-Right: Wind, Active Weapon & Ammo */}
        <div className="bg-[#111512]/86 border border-white/12 px-4 py-2.5 flex items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <Wind className="w-4 h-4 text-[#94a39b]" />
            <div>
              <div className="text-[11px] text-[#94a39b]">Wind</div>
              <div className="font-mono tabular-nums text-sm font-medium text-[#f4f1ea]">
                {hud.windSpeedMps.toFixed(1)} m/s
              </div>
            </div>
          </div>
          <div className="h-7 w-px bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#94a39b]">
              {hud.isReloading ? 'Reloading' : `${hud.weaponName} · ${ammoLabel}`}
            </div>
            <div
              className={`font-mono tabular-nums text-lg font-semibold leading-tight flex items-center gap-1.5 ${
                hud.weapon === 'rod' && hud.fishing.phase === 'bite'
                  ? 'text-[#f59e0b]'
                  : 'text-[#f4f1ea]'
              }`}
            >
              <span>
                {hud.weapon === 'rod'
                  ? fishingStatusLabel
                  : `${hud.ammo} / ${hud.maxAmmo}`}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Active Camp Supply Timers */}
      {(hud.scentMaskRemaining > 0 || hud.matchAmmoRemaining > 0) && (
        <div className="fixed top-20 right-4 z-20 pointer-events-none flex flex-col items-end gap-1.5">
          {hud.scentMaskRemaining > 0 && (
            <div className="bg-[#111512]/86 border border-[#34d399]/35 px-3 py-1 text-xs font-mono tabular-nums text-[#6ee7b7]">
              Scent-Mask {Math.ceil(hud.scentMaskRemaining)}s
            </div>
          )}
          {hud.matchAmmoRemaining > 0 && (
            <div className="bg-[#111512]/86 border border-[#f59e0b]/40 px-3 py-1 text-xs font-mono tabular-nums text-[#f59e0b]">
              Match Ammo +20% · {Math.ceil(hud.matchAmmoRemaining)}s
            </div>
          )}
        </div>
      )}

      {/* Hit / Kill / Catch Confirmation Banner */}
      {hud.lastHit ? (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="bg-[#111512]/90 border border-[#f59e0b]/45 px-4 py-2 flex items-center gap-3 text-sm shadow-lg">
            <span className="font-semibold text-[#f4f1ea]">
              {hud.lastHit.speciesName}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="text-[#f59e0b] font-medium capitalize">
              {hud.lastHit.hitZone} {hud.lastHit.isKill ? 'Harvest' : 'Hit'}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#d5d8d1]">
              {hud.lastHit.distanceMeters} m
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-[#f59e0b]">
              +{hud.lastHit.scoreAwarded}
            </span>
          </div>
        </div>
      ) : hud.fishing.lastCatch ? (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="bg-[#111512]/92 border border-[#34d399]/50 px-4 py-2 flex items-center gap-3 text-sm shadow-lg">
            <span className="font-semibold text-[#f4f1ea]">
              {hud.fishing.lastCatch.speciesName} Caught
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#d5d8d1]">
              {hud.fishing.lastCatch.weightKg.toFixed(2)} kg
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="text-[#6ee7b7] font-medium">
              {hud.fishing.lastCatch.grade}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-[#f59e0b]">
              +{hud.fishing.lastCatch.scoreAwarded} · +${hud.fishing.lastCatch.creditsAwarded}
            </span>
          </div>
        </div>
      ) : null}

      {/* Fishing Bite / Reeling / Cast Prompt OR Claimable / NPC Prompt */}
      {hud.weapon === 'rod' && hud.fishing.phase === 'bite' ? (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={onFishingAction}
            className="bg-[#f59e0b] hover:bg-[#d97706] text-[#111512] font-bold text-sm px-6 py-2.5 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-lg"
          >
            <span>BITE! Click or Press [F] to Hook Fish</span>
          </button>
        </div>
      ) : hud.weapon === 'rod' && hud.fishing.phase === 'reeling' ? (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="w-80 bg-[#111512]/92 border border-white/18 p-3.5 shadow-xl">
            <div className="flex items-center justify-between gap-2 text-xs mb-2">
              <span className="font-semibold text-[#f4f1ea]">
                {hud.fishing.hookedFishName ?? 'Fish Hooked'}
              </span>
              <span
                className={`font-medium ${
                  hud.fishing.isThrashing ? 'text-[#f87171]' : 'text-[#6ee7b7]'
                }`}
              >
                {hud.fishing.isThrashing
                  ? 'Thrashing · Release Click!'
                  : 'Hold Click / [F] to Reel'}
              </span>
            </div>

            <div className="mb-2">
              <div className="flex justify-between text-[11px] text-[#94a39b] mb-1">
                <span>Reel Progress</span>
                <span className="font-mono tabular-nums text-[#f4f1ea]">
                  {hud.fishing.progress}%
                </span>
              </div>
              <div className="h-2 bg-[#1c231f] border border-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#34d399] transition-all duration-75"
                  style={{ width: `${hud.fishing.progress}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#94a39b] mb-1">
                <span>Line Tension</span>
                <span className="font-mono tabular-nums text-[#f4f1ea]">
                  {Math.round(hud.fishing.tension * 100)}%
                </span>
              </div>
              <div className="h-2 bg-[#1c231f] border border-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.fishing.tension > 0.78
                      ? 'bg-[#ef4444]'
                      : hud.fishing.tension > 0.5
                        ? 'bg-[#f59e0b]'
                        : 'bg-[#38bdf8]'
                  }`}
                  style={{ width: `${Math.round(hud.fishing.tension * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      ) : hud.nearbyLoot ? (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={onLootCredits}
            className="bg-[#f59e0b] hover:bg-[#d97706] text-[#111512] font-semibold text-sm px-5 py-2.5 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-lg"
          >
            <span>Loot ${hud.nearbyLoot.amount} Credits</span>
            <span className="font-mono text-xs opacity-80">[F]</span>
          </button>
        </div>
      ) : hud.nearbyClaimable ? (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={onClaimTrophy}
            className="bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-sm px-5 py-2.5 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <span>Claim {hud.nearbyClaimable.speciesName} (+50% Bonus)</span>
            <span className="font-mono text-xs opacity-80">[F]</span>
          </button>
        </div>
      ) : hud.nearbyInteractable ? (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-auto">
          <button
            type="button"
            onClick={onInteractNearby}
            className="bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-sm px-5 py-2.5 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <span>{hud.nearbyInteractable.prompt}</span>
            <span className="font-mono text-xs opacity-80">[F]</span>
          </button>
        </div>
      ) : hud.weapon === 'rod' ? (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div
            className={`bg-[#111512]/88 px-4 py-1.5 text-xs font-medium border whitespace-nowrap ${
              hud.fishing.phase === 'waiting'
                ? 'border-[#38bdf8]/40 text-[#bae6fd]'
                : hud.fishing.canCast
                  ? 'border-[#34d399]/45 text-[#6ee7b7]'
                  : 'border-white/12 text-[#c5c9c2]'
            }`}
          >
            {hud.fishing.phase === 'waiting'
              ? 'Bobber in creek · Watch for bite · Right-Click / [R] to reel in'
              : hud.fishing.canCast
                ? 'Creek water ready · Left-Click to cast line'
                : 'Walk to a riverbank or timber bridge & aim at creek water to cast'}
          </div>
        </div>
      ) : null}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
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

        <div className="bg-[#111512]/90 border border-white/15 px-3 py-2 flex flex-wrap items-center justify-center gap-2 max-w-[96vw]">
          {/* Weapon Arsenal Selector */}
          <div className="flex items-center bg-[#181d19] p-0.5 border border-white/10">
            {(
              [
                { id: 'rifle', label: '1 Rifle' },
                { id: 'crossbow', label: '2 Crossbow' },
                { id: 'blowgun', label: '3 Blowgun' },
                { id: 'rod', label: '4 Rod' },
              ] as { id: WeaponId; label: string }[]
            ).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onSwitchWeapon(w.id)}
                className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  hud.weapon === w.id
                    ? 'bg-[#d97706] text-[#111512] font-semibold'
                    : 'text-[#94a39b] hover:text-[#e5e2da]'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-white/12 mx-0.5" aria-hidden="true" />

          {/* Stance & Quick Actions */}
          <button
            type="button"
            onClick={onToggleScope}
            disabled={hud.weapon === 'rod'}
            className={`px-3 py-1.5 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-45 ${
              hud.isScoped
                ? 'bg-[#d97706] text-[#111512]'
                : 'bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{hud.weapon === 'blowgun' ? 'Focus [Q]' : 'Scope [Q]'}</span>
          </button>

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
            onClick={onElkCall}
            disabled={hud.callCooldown > 0}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {hud.callCooldown > 0
              ? `Call (${Math.ceil(hud.callCooldown)}s)`
              : 'Elk Call [E]'}
          </button>

          <button
            type="button"
            onClick={hud.weapon === 'rod' ? onCancelFishing : onReload}
            disabled={
              hud.weapon === 'rod'
                ? hud.fishing.phase === 'idle'
                : hud.isReloading || hud.ammo >= hud.maxAmmo
            }
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>{hud.weapon === 'rod' ? 'Reel In [R]' : 'Reload [R]'}</span>
          </button>

          <button
            type="button"
            onClick={onUseBandage}
            disabled={hud.bandages <= 0 || hud.hp >= hud.maxHp}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#6ee7b7] hover:bg-[#272f29] disabled:opacity-45 disabled:text-[#94a39b] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
            title="Use bandage to restore +20 HP (B)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="font-mono tabular-nums">Bandage x{hud.bandages} [B]</span>
          </button>

          <div className="h-5 w-px bg-white/12 mx-0.5" aria-hidden="true" />

          {/* Time of Day Selector */}
          <div className="flex items-center bg-[#181d19] p-0.5 border border-white/10">
            {(['dawn', 'midday', 'dusk'] as TimeOfDay[]).map((tod) => (
              <button
                key={tod}
                type="button"
                onClick={() => onSetTimeOfDay(tod)}
                className={`px-2.5 py-1 text-xs font-medium capitalize whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  hud.timeOfDay === tod
                    ? 'bg-[#2c352e] text-[#f4f1ea]'
                    : 'text-[#94a39b] hover:text-[#e5e2da]'
                }`}
              >
                {tod}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-white/12 mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenTrophies}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Trophy Ledger
          </button>

          <button
            type="button"
            onClick={onGoHome}
            className="px-3 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 text-[#f59e0b]" />
            <span>Finish &amp; Go Home</span>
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

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause hunt"
            className="px-2.5 py-1.5 text-xs font-medium bg-[#1c221e] text-[#e5e2da] hover:bg-[#272f29] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Pause [P]</span>
          </button>
        </div>
      </div>

      {/* Knocked Out Modal Overlay */}
      {hud.isKnockedOut && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#180b0b]/76">
          <div className="w-full max-w-md bg-[#111512] border border-[#ef4444]/45 p-7 shadow-2xl text-center">
            <div className="text-xs font-medium text-[#f87171] mb-1">
              0 / {hud.maxHp} HP
            </div>
            <h2
              className="text-3xl font-bold text-[#f4f1ea]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {hud.knockoutReason === 'poacher'
                ? 'Shot by a Poacher'
                : 'Mauled by a Grizzly'}
            </h2>
            <p className="text-sm text-[#c5c9c2] mt-2 leading-relaxed">
              {hud.knockoutReason === 'poacher'
                ? 'A valley poacher caught you in their 15m firing line. Regroup at camp with full health, or pick up bandages and protective gear at the Outfitter.'
                : 'A grizzly bear overwhelmed you in the valley. Regroup at camp with full health, or pick up bandages and protective gear at the Outfitter.'}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onRespawnAtCamp}
                className="px-6 py-2.5 bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                Respawn at Camp (Full HP)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

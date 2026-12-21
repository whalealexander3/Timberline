import React, { useEffect, useState } from 'react';
import { Award, Check, Copy, Download, FileCode2, FolderOpen, Home, SlidersHorizontal, Trash2, Users, X } from 'lucide-react';
import { GameMode, HudSnapshot, MapId, TimeOfDay, TrophyRecord } from '../game/types';
import { MAP_CONFIGS, MAP_ORDER, SPECIES_META } from '../game/worldCatalog';

interface OverlayModalsProps {
  hud: HudSnapshot;
  trophies: TrophyRecord[];
  mountedCount: number;
  showLedger: boolean;
  showHtmlCode: boolean;
  showSaveFiles: boolean;
  showMultiplayer: boolean;
  showSettings: boolean;
  suppressPause?: boolean;
  onCloseLedger: () => void;
  onOpenLedger: () => void;
  onOpenHtmlCode: () => void;
  onCloseHtmlCode: () => void;
  onOpenSaveFiles: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  onOpenShop: () => void;
  onStartHunt: (mode: GameMode) => void;
  onEnterHome: () => void;
  onResume: () => void;
  onReturnToTitle: () => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onSetMap: (mapId: MapId) => void;
  onClearTrophies: () => void;
}

export const OverlayModals: React.FC<OverlayModalsProps> = ({
  hud,
  trophies,
  mountedCount,
  showLedger,
  showHtmlCode,
  showSaveFiles,
  showMultiplayer,
  showSettings,
  suppressPause = false,
  onCloseLedger,
  onOpenLedger,
  onOpenHtmlCode,
  onCloseHtmlCode,
  onOpenSaveFiles,
  onOpenMultiplayer,
  onOpenSettings,
  onOpenShop,
  onStartHunt,
  onEnterHome,
  onResume,
  onReturnToTitle,
  onSetTimeOfDay,
  onSetMap,
  onClearTrophies,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameMode>(hud.mode);
  const [htmlSource, setHtmlSource] = useState<string>('');
  const [htmlLoading, setHtmlLoading] = useState(false);
  const [copiedHtml, setCopiedHtml] = useState(false);

  useEffect(() => {
    if (!showHtmlCode || htmlSource) return;
    let cancelled = false;
    setHtmlLoading(true);
    fetch('./timberline.html')
      .then((res) => {
        if (!res.ok) throw new Error('Unavailable');
        return res.text();
      })
      .then((text) => {
        if (!cancelled) {
          setHtmlSource(text);
          setHtmlLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          const fallback = `<!doctype html>\n${document.documentElement.outerHTML}`;
          setHtmlSource(fallback);
          setHtmlLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showHtmlCode, htmlSource]);

  const handleCopyHtml = async () => {
    if (!htmlSource) return;
    try {
      await navigator.clipboard.writeText(htmlSource);
      setCopiedHtml(true);
      window.setTimeout(() => setCopiedHtml(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadHtml = () => {
    if (!htmlSource) return;
    const blob = new Blob([htmlSource], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'timberline.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const accuracy =
    hud.shotsFired > 0
      ? Math.round((hud.shotsHit / hud.shotsFired) * 100)
      : 0;

  return (
    <>
      {/* Title Screen */}
      {hud.phase === 'title' && !showLedger && !showHtmlCode && !showSaveFiles && !showMultiplayer && !showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#0e120f]/45">
          <div className="w-full max-w-xl bg-[#111512]/94 border border-white/15 p-8 shadow-2xl">
            <div className="flex items-center justify-between gap-4 text-xs text-[#94a39b] mb-3">
              <span>{MAP_CONFIGS[hud.mapId].name}</span>
              <span className="font-mono tabular-nums">
                Best Score: {hud.highScore.toLocaleString()} · {trophies.length} Trophies · {mountedCount}/8 Mounted
              </span>
            </div>

            <h1
              className="text-4xl md:text-5xl font-bold tracking-tight text-[#f4f1ea] mb-3"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              Timberline
            </h1>

            <p className="text-sm md:text-base text-[#c5c9c2] leading-relaxed mb-5">
              Hunt 8 species across 4 wilderness reserves — whitetail bucks, bull elk, moose, grizzly bears, gray wolves, bighorn rams, mountain boar, and red foxes.
            </p>

            {/* Reserve Map Selector */}
            <div className="mb-5">
              <div className="text-xs font-medium text-[#94a39b] mb-2">
                Select Reserve Map
              </div>
              <div className="grid grid-cols-2 gap-2">
                {MAP_ORDER.map((id) => {
                  const cfg = MAP_CONFIGS[id];
                  const active = hud.mapId === id;
                  const uniqueSpecies = Array.from(new Set(cfg.respawnPool))
                    .map((s) => SPECIES_META[s].name.replace('Alpine Bull ', '').replace('Bull ', '').replace('Mountain ', '').replace('Whitetail ', '').replace('Grizzly ', '').replace('Gray ', '').replace('Red ', '').replace('Bighorn ', 'Bighorn '))
                    .join(' · ');
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSetMap(id)}
                      className={`text-left p-2.5 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#212a24] border-[#f59e0b]/70 text-[#f4f1ea]'
                          : 'bg-[#171c18] border-white/10 text-[#c5c9c2] hover:bg-[#1e2520]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f4f1ea]">
                          {cfg.name}
                        </span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: cfg.badgeColor }}
                        />
                      </div>
                      <div className="text-[11px] text-[#94a39b] mt-0.5 truncate">
                        {cfg.subtitle}
                      </div>
                      <div className="text-[10px] text-[#7a8981] font-mono mt-1 truncate">
                        {uniqueSpecies}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode & Time Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div>
                <div className="text-xs font-medium text-[#94a39b] mb-2">
                  Hunt Mode
                </div>
                <div className="grid grid-cols-2 bg-[#181d19] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setSelectedMode('expedition')}
                    className={`py-2 px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      selectedMode === 'expedition'
                        ? 'bg-[#2c352e] text-[#f4f1ea]'
                        : 'text-[#94a39b] hover:text-[#e5e2da]'
                    }`}
                  >
                    3-Min Expedition
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMode('freehunt')}
                    className={`py-2 px-3 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      selectedMode === 'freehunt'
                        ? 'bg-[#2c352e] text-[#f4f1ea]'
                        : 'text-[#94a39b] hover:text-[#e5e2da]'
                    }`}
                  >
                    Free Hunt
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#94a39b] mb-2">
                  Time of Day
                </div>
                <div className="grid grid-cols-3 bg-[#181d19] p-1 border border-white/10">
                  {(['dawn', 'midday', 'dusk'] as TimeOfDay[]).map((tod) => (
                    <button
                      key={tod}
                      type="button"
                      onClick={() => onSetTimeOfDay(tod)}
                      className={`py-2 px-2 text-xs font-medium capitalize whitespace-nowrap transition-colors cursor-pointer ${
                        hud.timeOfDay === tod
                          ? 'bg-[#2c352e] text-[#f4f1ea]'
                          : 'text-[#94a39b] hover:text-[#e5e2da]'
                      }`}
                    >
                      {tod}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Primary CTA & Lodge */}
            <div className="flex flex-wrap items-center gap-3 mb-7">
              <button
                type="button"
                onClick={() => onStartHunt(selectedMode)}
                className="px-6 py-3 bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
              >
                Start Hunt
              </button>
              <button
                type="button"
                onClick={onOpenMultiplayer}
                className="px-5 py-3 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#f59e0b]" />
                <span>
                  {hud.mpRoomCode ? `Room ${hud.mpRoomCode}` : 'Multiplayer'}
                </span>
              </button>
              <button
                type="button"
                onClick={onEnterHome}
                className="px-5 py-3 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Home className="w-4 h-4 text-[#f59e0b]" />
                <span>Lodge (Home)</span>
              </button>
              <button
                type="button"
                onClick={onOpenLedger}
                className="px-5 py-3 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Award className="w-4 h-4 text-[#f59e0b]" />
                <span>Trophy Ledger</span>
              </button>
              <button
                type="button"
                onClick={onOpenSaveFiles}
                className="px-4 py-3 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#f59e0b]" />
                <span>Savefiles</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-4 py-3 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#f59e0b]" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onOpenHtmlCode}
                className="px-4 py-3 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <FileCode2 className="w-4 h-4 text-[#f59e0b]" />
                <span>HTML Code</span>
              </button>
            </div>

            {/* Clean Controls Reference */}
            <div className="border-t border-white/10 pt-5 grid grid-cols-2 sm:grid-cols-4 gap-y-2.5 gap-x-4 text-xs text-[#94a39b]">
              <div>
                <span className="text-[#f4f1ea] font-mono">WASD</span> Move
              </div>
              <div>
                <span className="text-[#f4f1ea] font-mono">Left Click</span> Fire
              </div>
              <div>
                <span className="text-[#f4f1ea] font-mono">Right Click / Q</span> Aim
              </div>
              <div>
                <span className="text-[#f4f1ea] font-mono">1–4</span> Weapons &amp; Rod
              </div>
              <div>
                <span className="text-[#f4f1ea] font-mono">Space</span> Jump / Breath
              </div>
              <div>
                <span className="text-[#f4f1ea] font-mono">C / Shift</span> Crouch / Sprint
              </div>
              <div>
                <span className="text-[#f4f1ea] font-mono">E / R / F</span> Call / Reload / Interact
              </div>
              <div>
                <span className="text-[#f4f1ea] font-mono">U / H / P</span> View / Dock / Pause
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && !showLedger && !showHtmlCode && !showSaveFiles && !showMultiplayer && !showSettings && !suppressPause && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#0e120f]/70">
          <div className="w-full max-w-md bg-[#111512] border border-white/15 p-7 shadow-2xl">
            <h2
              className="text-2xl font-bold text-[#f4f1ea] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Hunt Paused
            </h2>
            <p className="text-sm text-[#94a39b] mb-4">
              {MAP_CONFIGS[hud.mapId].name} · Score {hud.score.toLocaleString()} · {hud.harvests} Harvests · Accuracy {accuracy}%
            </p>

            {/* Quick Reserve Switcher */}
            <div className="mb-4">
              <div className="text-[11px] font-medium text-[#94a39b] mb-1.5">
                Travel to Reserve Map
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {MAP_ORDER.map((id) => {
                  const cfg = MAP_CONFIGS[id];
                  const active = hud.mapId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSetMap(id)}
                      className={`py-1.5 px-2.5 text-xs font-medium border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2c352e] border-[#f59e0b]/60 text-[#f4f1ea]'
                          : 'bg-[#181d19] border-white/10 text-[#94a39b] hover:text-[#e5e2da]'
                      }`}
                    >
                      {cfg.shortName}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-2.5 px-4 bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-sm transition-colors cursor-pointer"
              >
                Resume Hunt
              </button>
              <button
                type="button"
                onClick={onOpenMultiplayer}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#f59e0b]" />
                <span>
                  {hud.mpRoomCode
                    ? `Multiplayer · ${hud.mpRoomCode} (${hud.mpPlayerCount}/8)`
                    : 'Multiplayer (Join or Create Room)'}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenShop}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm transition-colors cursor-pointer"
              >
                Outfitter Shop (Buy &amp; Sell{hud.bag.length > 0 ? ` · ${hud.bag.length} in Pack` : ''})
              </button>
              <button
                type="button"
                onClick={onEnterHome}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4 text-[#f59e0b]" />
                <span>Finish Hunt &amp; Go Home</span>
              </button>
              <button
                type="button"
                onClick={onOpenLedger}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm transition-colors cursor-pointer"
              >
                View Trophy Ledger
              </button>
              <button
                type="button"
                onClick={onOpenSaveFiles}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#f59e0b]" />
                <span>Savefiles (Save &amp; Load)</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#f59e0b]" />
                <span>Audio Settings</span>
              </button>
              <button
                type="button"
                onClick={onOpenHtmlCode}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <FileCode2 className="w-4 h-4 text-[#f59e0b]" />
                <span>Export HTML Code</span>
              </button>
              <button
                type="button"
                onClick={() => onStartHunt(hud.mode)}
                className="w-full py-2.5 px-4 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/10 font-medium text-sm transition-colors cursor-pointer"
              >
                Restart Hunt
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="w-full py-2.5 px-4 text-[#94a39b] hover:text-[#f4f1ea] text-sm font-medium transition-colors cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Expedition Summary Modal */}
      {hud.phase === 'summary' && !showLedger && !showHtmlCode && !showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#0e120f]/75">
          <div className="w-full max-w-lg bg-[#111512] border border-white/15 p-8 shadow-2xl">
            <div className="text-xs text-[#f59e0b] font-medium mb-1">
              Expedition Complete
            </div>
            <h2
              className="text-3xl font-bold text-[#f4f1ea] mb-6"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Field Report
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-white/10 mb-7">
              <div>
                <div className="text-xs text-[#94a39b]">Final Score</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#f59e0b]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#94a39b]">Best Score</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#f4f1ea]">
                  {hud.highScore.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#94a39b]">Harvests</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#f4f1ea]">
                  {hud.harvests}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#94a39b]">Accuracy</div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#f4f1ea]">
                  {accuracy}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onEnterHome}
                className="px-6 py-2.5 bg-[#d97706] hover:bg-[#b45309] text-[#111512] font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Go to Lodge &amp; Mount</span>
              </button>
              <button
                type="button"
                onClick={() => onStartHunt(hud.mode)}
                className="px-5 py-2.5 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors cursor-pointer"
              >
                Hunt Again
              </button>
              <button
                type="button"
                onClick={onOpenLedger}
                className="px-5 py-2.5 bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors cursor-pointer"
              >
                Trophy Ledger
              </button>
              <button
                type="button"
                onClick={onReturnToTitle}
                className="px-4 py-2.5 text-[#94a39b] hover:text-[#f4f1ea] text-sm font-medium transition-colors cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trophy Ledger Modal */}
      {showLedger && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0e120f]/80">
          <div className="w-full max-w-2xl bg-[#111512] border border-white/15 p-6 md:p-7 shadow-2xl max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <h2
                  className="text-2xl font-bold text-[#f4f1ea]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Trophy Ledger
                </h2>
                <div className="text-xs text-[#94a39b] font-mono tabular-nums mt-0.5">
                  {trophies.length} Recorded Harvests · High Score{' '}
                  {hud.highScore.toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {trophies.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearTrophies}
                    className="px-3 py-1.5 text-xs font-medium text-[#c5c9c2] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseLedger}
                  aria-label="Close trophy ledger"
                  className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1 mt-4">
              {trophies.length === 0 ? (
                <div className="py-14 text-center text-sm text-[#94a39b]">
                  No trophies harvested yet. Enter the valley and take a clean shot to log your first harvest.
                </div>
              ) : (
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-xs text-[#94a39b]">
                      <th className="py-2.5 pr-4 font-medium">Species</th>
                      <th className="py-2.5 pr-4 font-medium">Grade</th>
                      <th className="py-2.5 pr-4 font-medium">Placement</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Distance</th>
                      <th className="py-2.5 font-medium text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trophies.map((t) => (
                      <tr
                        key={`${t.id}_${t.timestamp}`}
                        className="border-b border-white/5 text-[#e5e2da]"
                      >
                        <td className="py-2.5 pr-4 font-medium">
                          {t.speciesName}
                        </td>
                        <td
                          className={`py-2.5 pr-4 font-medium ${
                            t.grade === 'Diamond'
                              ? 'text-[#38bdf8]'
                              : t.grade === 'Gold'
                                ? 'text-[#f59e0b]'
                                : t.grade === 'Silver'
                                  ? 'text-[#cbd5e1]'
                                  : 'text-[#d97706]'
                          }`}
                        >
                          {t.grade}
                        </td>
                        <td className="py-2.5 pr-4 capitalize text-[#c5c9c2]">
                          {t.hitZone}
                          {t.claimedBonus ? ' · Claimed' : ''}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#c5c9c2]">
                          {t.distanceMeters} m
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#f59e0b]">
                          +{t.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Standalone HTML Code Export Modal */}
      {showHtmlCode && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0e120f]/82">
          <div className="w-full max-w-3xl bg-[#111512] border border-white/15 p-6 md:p-7 shadow-2xl max-h-[86vh] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <h2
                  className="text-2xl font-bold text-[#f4f1ea]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Standalone HTML Code
                </h2>
                <div className="text-xs text-[#94a39b] font-mono tabular-nums mt-0.5">
                  Single-file playable build ·{' '}
                  {htmlSource
                    ? `${(htmlSource.length / 1024).toFixed(1)} kB`
                    : 'Loading...'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyHtml}
                  disabled={htmlLoading || !htmlSource}
                  className="px-3.5 py-2 text-xs font-medium text-[#e5e2da] bg-[#1b211d] hover:bg-[#252d28] border border-white/12 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {copiedHtml ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#34d399]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#f59e0b]" />
                      <span>Copy HTML</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  disabled={htmlLoading || !htmlSource}
                  className="px-4 py-2 text-xs font-semibold text-[#111512] bg-[#d97706] hover:bg-[#b45309] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download timberline.html</span>
                </button>
                <button
                  type="button"
                  onClick={onCloseHtmlCode}
                  aria-label="Close HTML code modal"
                  className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-xs text-[#94a39b] mt-3 mb-3">
              Self-contained HTML document with all 3D terrain, rivers, bridges, weapons, bullet holes, wildlife, and Lodge trophy mounting bundled inline—open directly in any browser.
            </p>

            <textarea
              readOnly
              wrap="off"
              spellCheck={false}
              aria-label="Standalone HTML source code"
              value={htmlLoading ? 'Building standalone HTML...' : htmlSource}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full flex-1 min-h-[300px] bg-[#0b0e0c] border border-white/10 p-3.5 font-mono text-[11px] leading-relaxed text-[#c5c9c2] resize-none focus:outline-none focus:border-[#f59e0b]/50 select-text"
            />
          </div>
        </div>
      )}
    </>
  );
};

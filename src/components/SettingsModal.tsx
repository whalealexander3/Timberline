import React, { useEffect } from 'react';
import {
  Music,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface SettingsModalProps {
  open: boolean;
  hud: HudSnapshot;
  onClose: () => void;
  onToggleMute: () => void;
  onSetSfxEnabled: (enabled: boolean) => void;
  onSetSfxVolume: (volume: number) => void;
  onSetMusicEnabled: (enabled: boolean) => void;
  onSetMusicVolume: (volume: number) => void;
  onTestSfx: () => void;
  onResetAudio: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  hud,
  onClose,
  onToggleMute,
  onSetSfxEnabled,
  onSetSfxVolume,
  onSetMusicEnabled,
  onSetMusicVolume,
  onTestSfx,
  onResetAudio,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const sfxPct = Math.round(hud.sfxVolume * 100);
  const musicPct = Math.round(hud.musicVolume * 100);
  const sfxActive = !hud.muted && hud.sfxEnabled && sfxPct > 0;
  const musicActive = !hud.muted && hud.musicEnabled && musicPct > 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0e120f]/75">
      <div className="w-full max-w-md bg-[#111512] border border-white/15 p-7 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#f59e0b]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Audio Preferences</span>
            </div>
            <h2
              className="text-2xl font-bold text-[#f4f1ea] mt-0.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Master Mute Row */}
        <div className="mt-5 flex items-center justify-between gap-3 bg-[#181d19] border border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5">
            {hud.muted ? (
              <VolumeX className="w-4 h-4 text-[#f87171]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#f59e0b]" />
            )}
            <div>
              <div className="text-sm font-semibold text-[#f4f1ea]">Master Audio</div>
              <div className="text-[11px] text-[#94a39b]">
                {hud.muted ? 'All game sound is muted' : 'Active'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className={`px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              hud.muted
                ? 'bg-[#2a1c1c] border-[#ef4444]/50 text-[#fca5a5] hover:bg-[#382323]'
                : 'bg-[#2c352e] border-[#f59e0b]/45 text-[#f4f1ea] hover:bg-[#37423a]'
            }`}
          >
            {hud.muted ? 'Unmute All' : 'Mute All'}
          </button>
        </div>

        {/* Sound Effects Controls */}
        <div className="mt-4 bg-[#181d19] border border-white/10 p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Volume2
                className={`w-4 h-4 ${sfxActive ? 'text-[#f59e0b]' : 'text-[#6c7670]'}`}
              />
              <div>
                <div className="text-sm font-semibold text-[#f4f1ea]">
                  Sound Effects (SFX)
                </div>
                <div className="text-[11px] text-[#94a39b]">
                  Shots, footsteps, wildlife, fishing &amp; loot
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetSfxEnabled(!hud.sfxEnabled)}
              className={`px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                hud.sfxEnabled
                  ? 'bg-[#d97706] border-[#d97706] text-[#111512]'
                  : 'bg-[#111512] border-white/15 text-[#94a39b] hover:text-[#e5e2da]'
              }`}
            >
              {hud.sfxEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={sfxPct}
              aria-label="Sound effects volume"
              onChange={(e) => onSetSfxVolume(Number(e.target.value) / 100)}
              className="flex-1 h-1.5 accent-[#d97706] bg-[#2a312c] cursor-pointer"
            />
            <span className="w-10 text-right font-mono tabular-nums text-xs font-semibold text-[#f4f1ea]">
              {hud.sfxEnabled ? `${sfxPct}%` : 'Off'}
            </span>
          </div>

          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={onTestSfx}
              disabled={!sfxActive}
              className="px-3 py-1 text-[11px] font-medium bg-[#111512] hover:bg-[#232a25] text-[#e5e2da] border border-white/12 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Test SFX
            </button>
          </div>
        </div>

        {/* Ambient Music & Nature Controls */}
        <div className="mt-3 bg-[#181d19] border border-white/10 p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2">
              <Music
                className={`w-4 h-4 ${musicActive ? 'text-[#38bdf8]' : 'text-[#6c7670]'}`}
              />
              <div>
                <div className="text-sm font-semibold text-[#f4f1ea]">
                  Ambient Music &amp; Nature
                </div>
                <div className="text-[11px] text-[#94a39b]">
                  Acoustic chords, wind breeze &amp; distant birds
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSetMusicEnabled(!hud.musicEnabled)}
              className={`px-3 py-1 text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                hud.musicEnabled
                  ? 'bg-[#0284c7] border-[#38bdf8]/70 text-[#f8fafc]'
                  : 'bg-[#111512] border-white/15 text-[#94a39b] hover:text-[#e5e2da]'
              }`}
            >
              {hud.musicEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={musicPct}
              aria-label="Ambient music volume"
              onChange={(e) => onSetMusicVolume(Number(e.target.value) / 100)}
              className="flex-1 h-1.5 accent-[#38bdf8] bg-[#2a312c] cursor-pointer"
            />
            <span className="w-10 text-right font-mono tabular-nums text-xs font-semibold text-[#f4f1ea]">
              {hud.musicEnabled ? `${musicPct}%` : 'Off'}
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetAudio}
            className="px-3 py-2 text-xs font-medium text-[#94a39b] hover:text-[#f4f1ea] bg-[#181d19] hover:bg-[#232a25] border border-white/10 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-sm font-semibold bg-[#d97706] hover:bg-[#b45309] text-[#111512] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

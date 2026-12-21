import React, { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen, Save, Trash2, Upload, X } from 'lucide-react';
import { HudSnapshot, SaveSlotEntry } from '../game/types';

interface SaveFilesModalProps {
  open: boolean;
  hud: HudSnapshot;
  trophyCount: number;
  mountedCount: number;
  slots: SaveSlotEntry[];
  statusMessage: { kind: 'ok' | 'err'; text: string } | null;
  onClose: () => void;
  onSaveSlot: (slotIndex: number, customName: string) => void;
  onLoadSlot: (slotIndex: number) => void;
  onDeleteSlot: (slotIndex: number) => void;
  onExportCurrent: (customName: string) => void;
  onExportSlot: (slotIndex: number) => void;
  onImportFile: (jsonText: string) => void;
}

function formatSavedTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Saved';
  }
}

function locationLabel(loc: 'title' | 'field' | 'lodge'): string {
  if (loc === 'lodge') return 'Timberline Lodge';
  if (loc === 'field') return 'Valley Field';
  return 'Camp Career';
}

export const SaveFilesModal: React.FC<SaveFilesModalProps> = ({
  open,
  hud,
  trophyCount,
  mountedCount,
  slots,
  statusMessage,
  onClose,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onExportCurrent,
  onExportSlot,
  onImportFile,
}) => {
  const [labelInput, setLabelInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setLocalError(null);
      onImportFile(text);
    } catch {
      setLocalError('Unable to read the selected savefile.');
    }
  };

  const activeBanner = localError
    ? { kind: 'err' as const, text: localError }
    : statusMessage;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0e120f]/82">
      <div className="w-full max-w-2xl bg-[#111512] border border-white/15 p-6 md:p-7 shadow-2xl max-h-[86vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h2
              className="text-2xl font-bold text-[#f4f1ea]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Savefiles
            </h2>
            <div className="text-xs text-[#94a39b] font-mono tabular-nums mt-0.5">
              Active: ${hud.credits.toLocaleString()} Credits · {trophyCount}{' '}
              Trophies · {mountedCount}/8 Mounted · {hud.bag.length} Pack
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close savefiles"
            className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Save Name & Portable File Controls */}
        <div className="mt-4 pb-4 border-b border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            maxLength={48}
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="Optional save label (e.g. Elk Ridge Dawn)"
            aria-label="Save label"
            className="flex-1 min-w-0 bg-[#181d19] border border-white/12 px-3 py-2 text-sm text-[#f4f1ea] placeholder:text-[#6f7d75] focus:outline-none focus:border-[#f59e0b]"
          />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onExportCurrent(labelInput)}
              className="px-3.5 py-2 text-xs font-medium bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#f59e0b]" />
              <span>Download .json</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 text-xs font-semibold bg-[#d97706] hover:bg-[#b45309] text-[#111512] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import .json</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Inline Status Banner */}
        {activeBanner && (
          <div
            className={`mt-3 px-3.5 py-2 text-xs border ${
              activeBanner.kind === 'err'
                ? 'bg-[#2a1616] border-[#f87171]/35 text-[#fecaca]'
                : 'bg-[#17261c] border-[#34d399]/35 text-[#d1fae5]'
            }`}
          >
            {activeBanner.text}
          </div>
        )}

        {/* Local Save Slots */}
        <div className="overflow-y-auto flex-1 mt-4 divide-y divide-white/10">
          {slots.map((slot) => {
            const d = slot.data;
            return (
              <div
                key={slot.slotIndex}
                className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#f4f1ea]">
                    <span className="truncate">
                      {d ? d.name : `Save Slot ${slot.slotIndex + 1}`}
                    </span>
                  </div>
                  {d ? (
                    <div className="text-xs text-[#94a39b] font-mono tabular-nums mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-[#f59e0b]">
                        {locationLabel(d.location)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatSavedTime(d.savedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Best {d.highScore.toLocaleString()}</span>
                      <span aria-hidden="true">·</span>
                      <span>${d.credits.toLocaleString()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{d.trophies.length} Trophies</span>
                      <span aria-hidden="true">·</span>
                      <span>{d.mountedTrophies.length}/8 Mounted</span>
                    </div>
                  ) : (
                    <div className="text-xs text-[#6f7d75] mt-1">
                      Empty slot — save your current career, lodge mounts, and field position here.
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSaveSlot(slot.slotIndex, labelInput)}
                    className="px-3 py-1.5 text-xs font-medium bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span>{d ? 'Overwrite' : 'Save'}</span>
                  </button>

                  {d && (
                    <>
                      <button
                        type="button"
                        onClick={() => onLoadSlot(slot.slotIndex)}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#d97706] hover:bg-[#b45309] text-[#111512] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Load</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportSlot(slot.slotIndex)}
                        aria-label={`Export slot ${slot.slotIndex + 1} to JSON`}
                        className="p-1.5 text-[#c5c9c2] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] border border-white/10 transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSlot(slot.slotIndex)}
                        aria-label={`Delete save slot ${slot.slotIndex + 1}`}
                        className="p-1.5 text-[#c5c9c2] hover:text-[#fca5a5] bg-[#1b211d] hover:bg-[#2a1a1a] border border-white/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

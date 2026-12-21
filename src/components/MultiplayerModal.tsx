import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  LogOut,
  RefreshCw,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  MultiplayerSnapshot,
  RoomSummary,
} from '../game/multiplayerTypes';
import { MapId, TimeOfDay } from '../game/types';
import { MAP_CONFIGS, MAP_ORDER } from '../game/worldCatalog';

interface MultiplayerModalProps {
  open: boolean;
  mp: MultiplayerSnapshot;
  mapId: MapId;
  timeOfDay: TimeOfDay;
  onClose: () => void;
  onFetchRooms: () => Promise<RoomSummary[]>;
  onJoinRoom: (roomCode: string, name: string, create?: boolean) => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
  onSetTimeOfDay: (tod: TimeOfDay) => void;
  onSetMap: (mapId: MapId) => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  open,
  mp,
  mapId,
  timeOfDay,
  onClose,
  onFetchRooms,
  onJoinRoom,
  onLeaveRoom,
  onSendChat,
  onSetTimeOfDay,
  onSetMap,
}) => {
  const [nameInput, setNameInput] = useState(mp.playerName || 'Hunter');
  const [codeInput, setCodeInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setNameInput(mp.playerName || 'Hunter');
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mp.playerName, onClose]);

  const refreshRooms = async () => {
    setLoadingRooms(true);
    const list = await onFetchRooms();
    setRooms(list);
    setLoadingRooms(false);
  };

  useEffect(() => {
    if (open && !mp.roomCode) {
      void refreshRooms();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mp.roomCode]);

  useEffect(() => {
    if (open && mp.roomCode) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, mp.roomCode, mp.chat.length]);

  if (!open) return null;

  const isInRoom = mp.status === 'connected' && mp.roomCode !== null;

  const handleCopyCode = async () => {
    if (!mp.roomCode) return;
    try {
      await navigator.clipboard.writeText(mp.roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatInput('');
  };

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
              {isInRoom ? `Valley Room ${mp.roomCode}` : 'Multiplayer Valley'}
            </h2>
            <div className="text-xs text-[#94a39b] font-mono tabular-nums mt-0.5">
              {isInRoom
                ? `${mp.players.length}/8 Hunters Connected · Shared Herd & Weather`
                : 'Co-op hunting & fishing across synced alpine valley rooms'}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isInRoom && (
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3 py-1.5 text-xs font-medium bg-[#1b211d] hover:bg-[#252d28] text-[#e5e2da] border border-white/12 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#34d399]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#f59e0b]" />
                    <span>Copy Code</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close multiplayer modal"
              className="p-2 text-[#94a39b] hover:text-[#f4f1ea] bg-[#1b211d] hover:bg-[#252d28] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status / Error Banner */}
        {mp.error && (
          <div className="mt-3 px-3.5 py-2 text-xs bg-[#2a1616] border border-[#f87171]/35 text-[#fecaca]">
            {mp.error}
          </div>
        )}
        {mp.status === 'connecting' && !mp.error && (
          <div className="mt-3 px-3.5 py-2 text-xs bg-[#18211b] border border-white/12 text-[#c5c9c2]">
            Connecting to Timberline multiplayer server...
          </div>
        )}

        {!isInRoom ? (
          <div className="overflow-y-auto flex-1 mt-5 space-y-6">
            {/* Hunter Display Name */}
            <div>
              <label
                htmlFor="mp-hunter-name"
                className="block text-xs font-medium text-[#94a39b] mb-2"
              >
                Hunter Name
              </label>
              <input
                id="mp-hunter-name"
                type="text"
                maxLength={20}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Enter your display name"
                className="w-full bg-[#181d19] border border-white/12 px-3.5 py-2.5 text-sm text-[#f4f1ea] placeholder:text-[#6f7d75] focus:outline-none focus:border-[#f59e0b]"
              />
            </div>

            {/* Quick Actions: Join Public or Create Private Room */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={mp.status === 'connecting'}
                onClick={() => onJoinRoom('PUBLIC', nameInput, false)}
                className="py-3 px-4 bg-[#d97706] hover:bg-[#b45309] disabled:opacity-60 text-[#111512] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Join Public Valley</span>
              </button>
              <button
                type="button"
                disabled={mp.status === 'connecting'}
                onClick={() => onJoinRoom('', nameInput, true)}
                className="py-3 px-4 bg-[#1b211d] hover:bg-[#252d28] disabled:opacity-60 text-[#e5e2da] border border-white/12 font-medium text-sm transition-colors cursor-pointer"
              >
                Create Private Room
              </button>
            </div>

            {/* Join by Code */}
            <div className="border-t border-white/10 pt-5">
              <label
                htmlFor="mp-room-code"
                className="block text-xs font-medium text-[#94a39b] mb-2"
              >
                Join by Room Code
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (codeInput.trim() && mp.status !== 'connecting') {
                    onJoinRoom(codeInput, nameInput, false);
                  }
                }}
                className="flex items-center gap-2.5"
              >
                <input
                  id="mp-room-code"
                  type="text"
                  maxLength={8}
                  value={codeInput}
                  onChange={(e) =>
                    setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder="e.g. PUBLIC or 6-char code"
                  className="flex-1 bg-[#181d19] border border-white/12 px-3.5 py-2 text-sm font-mono uppercase text-[#f4f1ea] placeholder:text-[#6f7d75] focus:outline-none focus:border-[#f59e0b]"
                />
                <button
                  type="submit"
                  disabled={!codeInput.trim() || mp.status === 'connecting'}
                  className="px-5 py-2 bg-[#2c352e] hover:bg-[#38443a] disabled:opacity-45 text-[#f4f1ea] text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
                >
                  Join Room
                </button>
              </form>
            </div>

            {/* Live Active Rooms */}
            <div className="border-t border-white/10 pt-5">
              <div className="flex items-center justify-between mb-3">
                <div className="text-xs font-medium text-[#94a39b]">
                  Active Valleys
                </div>
                <button
                  type="button"
                  onClick={refreshRooms}
                  className="text-xs text-[#c5c9c2] hover:text-[#f4f1ea] flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
              {rooms.length === 0 ? (
                <div className="text-xs text-[#6f7d75] py-3">
                  {loadingRooms
                    ? 'Checking active rooms...'
                    : 'No active rooms found — start one with Join Public Valley or Create Private Room.'}
                </div>
              ) : (
                <div className="divide-y divide-white/8 border-t border-white/8">
                  {rooms.map((r) => (
                    <div
                      key={r.roomCode}
                      className="py-2.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 text-sm">
                        <span className="font-mono font-semibold text-[#f4f1ea]">
                          {r.roomCode}
                        </span>
                        <span className="text-xs text-[#94a39b] font-mono tabular-nums">
                          {MAP_CONFIGS[r.mapId || 'timberline'].shortName} · {r.playerCount}/{r.maxPlayers} · {r.timeOfDay}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={r.playerCount >= r.maxPlayers}
                        onClick={() => onJoinRoom(r.roomCode, nameInput, false)}
                        className="px-3 py-1 text-xs font-medium bg-[#1b211d] hover:bg-[#252d28] disabled:opacity-40 text-[#e5e2da] border border-white/12 cursor-pointer"
                      >
                        {r.playerCount >= r.maxPlayers ? 'Full' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 mt-4 grid grid-cols-1 md:grid-cols-5 gap-5 overflow-hidden">
            {/* Hunters Roster & Room Controls */}
            <div className="md:col-span-2 flex flex-col gap-4 overflow-y-auto pr-1">
              <div>
                <div className="text-xs font-medium text-[#94a39b] mb-2">
                  Hunters in Valley
                </div>
                <div className="divide-y divide-white/8 border-y border-white/10">
                  {mp.players.map((p) => {
                    const isSelf = p.id === mp.selfId;
                    return (
                      <div
                        key={p.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div
                            className="font-semibold text-[#f4f1ea] truncate"
                            style={{ color: p.color }}
                          >
                            {p.name}
                            {isSelf ? ' (You)' : ''}
                          </div>
                          <div className="text-[#94a39b] capitalize">
                            {p.location} · {p.weapon}
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums text-[#c5c9c2] shrink-0">
                          <div>{p.score.toLocaleString()}</div>
                          <div className="text-[11px] text-[#94a39b]">
                            {p.harvests}H · {p.fishCaught}F
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#94a39b] mb-2">
                  Sync Valley Light
                </div>
                <div className="grid grid-cols-3 bg-[#181d19] p-1 border border-white/10">
                  {(['dawn', 'midday', 'dusk'] as TimeOfDay[]).map((tod) => (
                    <button
                      key={tod}
                      type="button"
                      onClick={() => onSetTimeOfDay(tod)}
                      className={`py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                        timeOfDay === tod
                          ? 'bg-[#2c352e] text-[#f4f1ea]'
                          : 'text-[#94a39b] hover:text-[#e5e2da]'
                      }`}
                    >
                      {tod}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#94a39b] mb-2">
                  Sync Reserve Map
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MAP_ORDER.map((id) => {
                    const cfg = MAP_CONFIGS[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSetMap(id)}
                        className={`py-1.5 px-2 text-xs font-medium border text-left transition-colors cursor-pointer ${
                          mapId === id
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

              <button
                type="button"
                onClick={onLeaveRoom}
                className="mt-auto py-2 px-3 bg-[#1b211d] hover:bg-[#2a1a1a] text-[#e5e2da] hover:text-[#fecaca] border border-white/12 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave Room</span>
              </button>
            </div>

            {/* Live Room Chat */}
            <div className="md:col-span-3 flex flex-col min-h-[260px] border-t md:border-t-0 md:border-l border-white/10 pt-4 md:pt-0 md:pl-5">
              <div className="text-xs font-medium text-[#94a39b] mb-2">
                Camp Radio Chat
              </div>
              <div className="flex-1 overflow-y-auto bg-[#0b0e0c] border border-white/10 p-3 space-y-2 text-xs">
                {mp.chat.length === 0 ? (
                  <div className="text-[#6f7d75] py-6 text-center">
                    Say hello or call out a trophy sighting.
                  </div>
                ) : (
                  mp.chat.map((entry) => (
                    <div key={entry.id} className="leading-relaxed break-words">
                      {entry.kind === 'system' ? (
                        <span className="text-[#94a39b] italic">{entry.text}</span>
                      ) : (
                        <>
                          <span
                            className="font-semibold mr-1.5"
                            style={{ color: entry.color }}
                          >
                            {entry.senderName}:
                          </span>
                          <span className="text-[#e5e2da]">{entry.text}</span>
                        </>
                      )}
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleChatSubmit} className="mt-2.5 flex gap-2">
                <input
                  type="text"
                  maxLength={160}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Message hunters in room..."
                  aria-label="Room chat message"
                  className="flex-1 min-w-0 bg-[#181d19] border border-white/12 px-3 py-2 text-xs text-[#f4f1ea] placeholder:text-[#6f7d75] focus:outline-none focus:border-[#f59e0b]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 bg-[#d97706] hover:bg-[#b45309] text-[#111512] text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

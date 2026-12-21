import {
  ClientMessage,
  RoomSummary,
  ServerMessage,
} from './multiplayerTypes';

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private onMessage: (msg: ServerMessage) => void;
  private onStatusChange: (
    status: 'offline' | 'connecting' | 'connected' | 'unavailable' | 'error',
    error?: string,
  ) => void;

  private intentionallyClosed = false;
  private joined = false;
  private reconnectTimer: number | null = null;
  private pendingJoin: Extract<ClientMessage, { type: 'room:join' }> | null =
    null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 6;

  constructor(
    onMessage: (msg: ServerMessage) => void,
    onStatusChange: (
      status: 'offline' | 'connecting' | 'connected' | 'unavailable' | 'error',
      error?: string,
    ) => void,
  ) {
    this.onMessage = onMessage;
    this.onStatusChange = onStatusChange;
  }

  public isAvailable(): boolean {
    return (
      typeof window !== 'undefined' &&
      (window.location.protocol === 'http:' ||
        window.location.protocol === 'https:') &&
      typeof WebSocket !== 'undefined'
    );
  }

  public async fetchRooms(): Promise<RoomSummary[]> {
    if (!this.isAvailable()) return [];
    try {
      const res = await fetch('/api/multiplayer/rooms', {
        cache: 'no-store',
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { rooms?: RoomSummary[] };
      return Array.isArray(data.rooms) ? data.rooms : [];
    } catch {
      return [];
    }
  }

  public joinRoom(payload: Extract<ClientMessage, { type: 'room:join' }>): void {
    if (!this.isAvailable()) {
      this.onStatusChange(
        'unavailable',
        'Multiplayer requires the live Timberline server (unavailable in offline HTML file).',
      );
      return;
    }

    this.intentionallyClosed = false;
    this.joined = false;
    this.clearReconnectTimer();
    this.pendingJoin = payload;
    this.reconnectAttempts = 0;
    this.onStatusChange('connecting');

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send(payload);
      return;
    }

    this.openSocket();
  }

  public leaveRoom(): void {
    this.intentionallyClosed = true;
    this.joined = false;
    this.pendingJoin = null;
    this.clearReconnectTimer();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ type: 'room:leave' });
    }
    this.closeSocket();
    this.onStatusChange('offline');
  }

  public send(msg: ClientMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // ignore send errors on closing socket
    }
  }

  public dispose(): void {
    this.intentionallyClosed = true;
    this.joined = false;
    this.pendingJoin = null;
    this.clearReconnectTimer();
    this.closeSocket();
  }

  private openSocket(): void {
    this.closeSocket();
    this.onStatusChange('connecting');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.pendingJoin = null;
      this.joined = false;
      this.onStatusChange('error', 'Could not open multiplayer connection.');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.reconnectAttempts = 0;
      if (this.pendingJoin) {
        this.send(this.pendingJoin);
      } else {
        this.onStatusChange('connected');
      }
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws || typeof event.data !== 'string') return;
      try {
        const parsed = JSON.parse(event.data) as ServerMessage;
        if (parsed && typeof parsed === 'object' && typeof parsed.type === 'string') {
          if (parsed.type === 'room:joined') {
            this.joined = true;
            // Update reconnect target to the assigned room code (e.g., after create)
            if (this.pendingJoin) {
              this.pendingJoin = {
                type: 'room:join',
                roomCode: parsed.roomCode,
                name: this.pendingJoin.name,
                create: false,
              };
            }
            this.onMessage(parsed);
            this.onStatusChange('connected');
            return;
          }
          if (parsed.type === 'room:error') {
            if (!this.joined) {
              this.pendingJoin = null;
              this.intentionallyClosed = true;
              this.closeSocket();
            }
            this.onStatusChange('error', parsed.message);
            this.onMessage(parsed);
            return;
          }
          this.onMessage(parsed);
        }
      } catch {
        // ignore malformed packet
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      if (!this.intentionallyClosed && !this.pendingJoin) {
        this.onStatusChange('error', 'Lost connection to multiplayer server.');
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.joined = false;
      if (this.intentionallyClosed || !this.pendingJoin) {
        if (!this.intentionallyClosed) {
          this.onStatusChange('offline');
        }
        return;
      }
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    this.reconnectAttempts++;
    if (this.reconnectAttempts > this.maxReconnectAttempts) {
      this.pendingJoin = null;
      this.onStatusChange(
        'error',
        'Could not reach the multiplayer server. Please try joining again.',
      );
      return;
    }
    const delay = Math.min(5000, 800 * Math.pow(1.4, this.reconnectAttempts));
    this.onStatusChange('connecting', 'Reconnecting to valley...');
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.intentionallyClosed && this.pendingJoin) {
        this.openSocket();
      }
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocket(): void {
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onerror = null;
      old.onclose = null;
      try {
        old.close();
      } catch {
        // ignore
      }
    }
  }
}

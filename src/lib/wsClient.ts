import type { UserProfile } from '../types/game';

export type WsMessageHandler = (msg: Record<string, unknown>) => void;

class PikirgoalWsClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<WsMessageHandler>();
  private tokenGetter: (() => Promise<string | null>) | null = null;
  private currentProfile: UserProfile | null = null;
  private reconnectTimer: number | null = null;
  private isAuthenticated = false;
  private pendingQueue: Array<Record<string, unknown>> = [];

  public configure(
    getToken: () => Promise<string | null>,
    profile: UserProfile | null
  ): void {
    this.tokenGetter = getToken;
    this.currentProfile = profile;
    if (profile) {
      this.connect();
    } else {
      this.disconnect();
    }
  }

  public subscribe(handler: WsMessageHandler): () => void {
    this.listeners.add(handler);
    return () => {
      this.listeners.delete(handler);
    };
  }

  public isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN && this.isAuthenticated;
  }

  public send(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN && this.isAuthenticated) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.pendingQueue.push(payload);
      this.connect();
    }
  }

  private connect(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN ||
        this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const sock = new WebSocket(url);
    this.ws = sock;
    this.isAuthenticated = false;

    sock.onopen = async () => {
      if (!this.tokenGetter || !this.currentProfile) return;
      try {
        const token = await this.tokenGetter();
        if (!token || sock.readyState !== WebSocket.OPEN) return;
        sock.send(
          JSON.stringify({
            type: 'auth',
            token,
            profile: {
              displayName: this.currentProfile.displayName,
              username: this.currentProfile.username,
              role: this.currentProfile.role,
              avatarModel: this.currentProfile.avatarModel,
              hairStyle: this.currentProfile.hairStyle,
              jerseyStyle: this.currentProfile.jerseyStyle,
              jerseyNumber: this.currentProfile.jerseyNumber,
              teamColor: this.currentProfile.teamColor,
              cleatColor: this.currentProfile.cleatColor,
              profileFrame: this.currentProfile.profileFrame,
            },
          })
        );
      } catch {
        // Retry via reconnect timer
      }
    };

    sock.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as Record<string, unknown>;
        if (data.type === 'auth:ok') {
          this.isAuthenticated = true;
          const queued = this.pendingQueue.splice(0);
          queued.forEach((p) => {
            if (sock.readyState === WebSocket.OPEN) {
              sock.send(JSON.stringify(p));
            }
          });
        }
        this.listeners.forEach((fn) => fn(data));
      } catch {
        // Ignore malformed frame
      }
    };

    sock.onclose = () => {
      this.isAuthenticated = false;
      this.ws = null;
      if (this.currentProfile && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 2500);
      }
    };
  }

  public disconnect(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.pendingQueue = [];
    this.isAuthenticated = false;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export const wsClient = new PikirgoalWsClient();

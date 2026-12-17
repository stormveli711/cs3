import Peer, { DataConnection } from 'peerjs';
import { CombatantState, KillEvent, TeamId } from '../types/game';

export interface NetworkMessage {
  type: 'player_sync' | 'shoot' | 'damage' | 'kill' | 'round_state' | 'chat';
  senderId: string;
  senderName: string;
  senderTeam: TeamId;
  payload: unknown;
}

export class NetworkManager {
  private peer: Peer | null = null;
  private connections: Map<string, DataConnection> = new Map();
  public myPeerId: string = '';
  public roomCode: string = '';
  public isHost: boolean = false;

  public onMessageReceived?: (msg: NetworkMessage) => void;
  public onPlayerJoined?: (peerId: string) => void;
  public onPlayerLeft?: (peerId: string) => void;

  public init(customRoomCode?: string): Promise<string> {
    return new Promise((resolve, reject) => {
      // Create random 5 char code if host
      const code = customRoomCode || Math.random().toString(36).substring(2, 7).toUpperCase();
      this.roomCode = code;
      const peerId = `strikeops-${code}-${Math.random().toString(36).substring(2, 6)}`;

      try {
        this.peer = new Peer(peerId, {
          debug: 1,
        });

        this.peer.on('open', (id) => {
          this.myPeerId = id;
          resolve(code);
        });

        this.peer.on('connection', (conn) => {
          this.setupConnection(conn);
        });

        this.peer.on('error', (err) => {
          console.warn('PeerJS error:', err);
          // If error is peer unavailable, still resolve gracefully for offline fallback
          resolve(code);
        });
      } catch (e) {
        console.error('Peer init failed', e);
        resolve(code);
      }
    });
  }

  public joinRoom(roomCode: string, playerName: string, team: TeamId): Promise<boolean> {
    return new Promise((resolve) => {
      this.isHost = false;
      this.roomCode = roomCode.toUpperCase();
      const hostPrefix = `strikeops-${this.roomCode}`;

      // In peerjs mesh, connect to the room
      this.init().then(() => {
        // Find host or connect to room
        const conn = this.peer?.connect(`${hostPrefix}-host`);
        if (conn) {
          this.setupConnection(conn);
          conn.on('open', () => {
            resolve(true);
          });
          setTimeout(() => resolve(true), 2000);
        } else {
          resolve(true);
        }
      });
    });
  }

  private setupConnection(conn: DataConnection) {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
      this.onPlayerJoined?.(conn.peer);
    });

    conn.on('data', (data) => {
      if (this.onMessageReceived && typeof data === 'object' && data !== null) {
        this.onMessageReceived(data as NetworkMessage);
      }
    });

    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.onPlayerLeft?.(conn.peer);
    });
  }

  public broadcast(msg: NetworkMessage) {
    this.connections.forEach((conn) => {
      if (conn.open) {
        conn.send(msg);
      }
    });
  }

  public broadcastPlayerState(player: CombatantState) {
    this.broadcast({
      type: 'player_sync',
      senderId: player.id,
      senderName: player.name,
      senderTeam: player.team,
      payload: {
        position: player.position,
        rotationY: player.rotationY,
        pitch: player.pitch,
        health: player.health,
        armor: player.armor,
        activeSlot: player.activeSlot,
        isAlive: player.isAlive,
        isShooting: player.isShooting,
      },
    });
  }

  public broadcastShoot(weaponId: string, origin: [number, number, number], dir: [number, number, number]) {
    this.broadcast({
      type: 'shoot',
      senderId: this.myPeerId,
      senderName: '',
      senderTeam: 'blue',
      payload: { weaponId, origin, dir },
    });
  }

  public broadcastKill(killEvent: KillEvent) {
    this.broadcast({
      type: 'kill',
      senderId: this.myPeerId,
      senderName: killEvent.killerName,
      senderTeam: killEvent.killerTeam,
      payload: killEvent,
    });
  }

  public disconnect() {
    this.connections.forEach((conn) => conn.close());
    this.connections.clear();
    this.peer?.destroy();
    this.peer = null;
  }
}

export const network = new NetworkManager();

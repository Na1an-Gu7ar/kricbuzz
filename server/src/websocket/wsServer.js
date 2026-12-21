import { WebSocketServer, WebSocket } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';

class MatchWebSocketManager {
  constructor() {
    this.wss = null;
    this.heartbeatTimer = null;
    // Map<matchId, Set<clientState>>
    this.subscribers = new Map();
  }

  attach(httpServer) {
    this.wss = new WebSocketServer({ noServer: true });

    httpServer.on('upgrade', (request, socket, head) => {
      try {
        const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
        if (url.pathname !== '/ws') {
          socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
          socket.destroy();
          return;
        }

        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.handleConnection(ws, url).catch((err) => {
            console.error('WS connection setup error:', err);
            if (ws.readyState === WebSocket.OPEN) {
              ws.close(1011, 'Internal server error');
            }
          });
        });
      } catch {
        socket.destroy();
      }
    });

    // Heartbeat ping-pong every 30s to clean up stale connections
    this.heartbeatTimer = setInterval(() => {
      if (!this.wss) return;
      for (const ws of this.wss.clients) {
        if (ws.isAlive === false) {
          ws.terminate();
          continue;
        }
        ws.isAlive = false;
        ws.ping();
      }
    }, 30000);

    return this;
  }

  async handleConnection(ws, url) {
    const matchId = (url.searchParams.get('matchId') || 'demo').trim();
    const rawSince = url.searchParams.get('since');
    const since = rawSince !== null ? Number(rawSince) : 0;

    if (!matchId || Number.isNaN(since) || since < 0 || !Number.isInteger(since)) {
      ws.close(1008, 'Invalid matchId or since parameter');
      return;
    }

    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      ws.close(1008, `Unknown matchId: ${matchId}`);
      return;
    }

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    // Register client in REPLAYING state BEFORE querying MongoDB so no live ball
    // emitted during the async DB query can be missed.
    const client = {
      ws,
      matchId,
      state: 'REPLAYING',
      pendingQueue: [],
      lastSentSeq: since,
    };

    if (!this.subscribers.has(matchId)) {
      this.subscribers.set(matchId, new Set());
    }
    this.subscribers.get(matchId).add(client);

    const cleanup = () => {
      const set = this.subscribers.get(matchId);
      if (set) {
        set.delete(client);
        if (set.size === 0) {
          this.subscribers.delete(matchId);
        }
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === 'ping') {
          this.safeSend(ws, { type: 'pong', timestamp: Date.now() });
        }
      } catch {
        this.safeSend(ws, { type: 'error', message: 'Malformed JSON message' });
      }
    });

    // Query historical missed balls
    const missedBalls = await Ball.find({
      matchId,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean();

    // Client may have disconnected while the DB query was in flight
    if (ws.readyState !== WebSocket.OPEN) {
      cleanup();
      return;
    }

    // Send replayed balls in ascending sequence order
    let maxReplayedSeq = since;
    for (const ball of missedBalls) {
      this.safeSend(ws, {
        type: 'ball',
        seq: ball.seq,
        ball,
      });
      if (ball.seq > maxReplayedSeq) {
        maxReplayedSeq = ball.seq;
      }
    }

    // Atomically drain buffered live balls and transition to LIVE
    // (Single-threaded event loop guarantees no interleaving during this synchronous block)
    for (const queued of client.pendingQueue) {
      if (queued.type === 'ball') {
        if (queued.seq > maxReplayedSeq) {
          this.safeSend(ws, queued);
          maxReplayedSeq = queued.seq;
        }
      } else {
        this.safeSend(ws, queued);
      }
    }

    client.pendingQueue = [];
    client.lastSentSeq = maxReplayedSeq;
    client.state = 'LIVE';
  }

  broadcastBall(matchId, ball, matchSnapshot = null) {
    const set = this.subscribers.get(matchId);
    if (!set || set.size === 0) return;

    const payload = {
      type: 'ball',
      seq: ball.seq,
      ball,
      ...(matchSnapshot ? { match: matchSnapshot } : {}),
    };

    for (const client of set) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.state === 'REPLAYING') {
        client.pendingQueue.push(payload);
      } else if (ball.seq > client.lastSentSeq) {
        client.lastSentSeq = ball.seq;
        this.safeSend(client.ws, payload);
      }
    }
  }

  broadcastEvent(matchId, payload) {
    const set = this.subscribers.get(matchId);
    if (!set || set.size === 0) return;

    for (const client of set) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;
      if (client.state === 'REPLAYING') {
        client.pendingQueue.push(payload);
      } else {
        this.safeSend(client.ws, payload);
      }
    }
  }

  safeSend(ws, payload) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  close() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wss) {
      for (const ws of this.wss.clients) {
        ws.terminate();
      }
      this.wss.close();
      this.wss = null;
    }
    this.subscribers.clear();
  }
}

export const wsManager = new MatchWebSocketManager();

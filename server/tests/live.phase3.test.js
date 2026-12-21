import http from 'http';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import WebSocket from 'ws';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { ensureDemoMatch } from '../src/utils/seedDemoMatch.js';
import { wsManager } from '../src/websocket/wsServer.js';
import { matchSimulator } from '../src/simulator/matchSimulator.js';

let mongod;
let httpServer;
let baseWsUrl;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());

  const app = createApp();
  httpServer = http.createServer(app);
  wsManager.attach(httpServer);
  matchSimulator.configure({ wsBroadcaster: wsManager });

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', resolve);
  });
  const addr = httpServer.address();
  baseWsUrl = `ws://127.0.0.1:${addr.port}/ws`;
});

afterAll(async () => {
  await matchSimulator.stop();
  wsManager.close();
  await new Promise((resolve) => httpServer.close(resolve));
  await disconnectDB();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await matchSimulator.stop();
  await Promise.all([Match.deleteMany({}), Ball.deleteMany({})]);
  await ensureDemoMatch();
  await Match.updateOne({ matchId: 'demo' }, { $set: { isSimulating: true } });
});

function connectWsClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const received = [];
    ws.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'ball') {
        received.push({ seq: msg.seq, ball: msg.ball, receivedAt: Date.now() });
      }
    });
    ws.once('open', () => resolve({ ws, received }));
    ws.once('error', reject);
  });
}

async function waitForCount(arr, count, timeoutMs = 4000) {
  const start = Date.now();
  while (arr.length < count) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Timed out waiting for ${count} items; got ${arr.length}`);
    }
    await new Promise((r) => setTimeout(r, 20));
  }
}

describe('Phase 3: Live Match Engine & WebSocket Replay', () => {
  it('handles legal balls, wides, no-balls, wickets, and over progression accurately', async () => {
    // Ball 1: 4 runs (legal -> 0.1)
    const b1 = await matchSimulator.tick({
      type: 'four', batRuns: 4, extras: 0, extraType: null, isLegal: true, isWicket: false,
    });
    expect(b1.seq).toBe(1);
    expect(b1.oversAfter).toBe('0.1');
    expect(b1.scoreAfter).toBe(4);

    // Ball 2: Wide (illegal -> still 0.1, score 5)
    const b2 = await matchSimulator.tick({
      type: 'wide', batRuns: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false,
    });
    expect(b2.seq).toBe(2);
    expect(b2.isLegal).toBe(false);
    expect(b2.oversAfter).toBe('0.1');
    expect(b2.scoreAfter).toBe(5);

    // Ball 3: No-ball + 1 bat run (illegal -> still 0.1, score 7)
    const b3 = await matchSimulator.tick({
      type: 'noball', batRuns: 1, extras: 1, extraType: 'noball', isLegal: false, isWicket: false,
    });
    expect(b3.seq).toBe(3);
    expect(b3.isLegal).toBe(false);
    expect(b3.oversAfter).toBe('0.1');
    expect(b3.scoreAfter).toBe(7);

    // Balls 4..8: 5 more legal balls (1 wicket) -> completes over 1 (1.0)
    await matchSimulator.tick({ type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'wicket', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: 'bowled' });
    await matchSimulator.tick({ type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'six', batRuns: 6, extras: 0, extraType: null, isLegal: true, isWicket: false });
    const b8 = await matchSimulator.tick({ type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false });

    expect(b8.seq).toBe(8);
    expect(b8.over).toBe(1);
    expect(b8.ball).toBe(6);
    expect(b8.oversAfter).toBe('1.0');
    expect(b8.scoreAfter).toBe(14);
    expect(b8.wicketsAfter).toBe(1);
  });

  it('replays missed balls on reconnect (?since=<seq>) and transitions to live without gaps or duplicates', async () => {
    // Emit 3 historical balls before client connects
    await matchSimulator.tick({ type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'four', batRuns: 4, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false });

    // Connect with since=1 (should replay seq 2 and 3, then receive live seq 4 and 5)
    const { ws, received } = await connectWsClient(`${baseWsUrl}?matchId=demo&since=1`);
    await waitForCount(received, 2);

    // Emit 2 live balls
    await matchSimulator.tick({ type: 'six', batRuns: 6, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'double', batRuns: 2, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await waitForCount(received, 4);

    ws.close();
    expect(received.map((r) => r.seq)).toEqual([2, 3, 4, 5]);
  });

  it('prevents replay-to-live race condition when a ball arrives during DB replay query', async () => {
    await matchSimulator.tick({ type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false });

    // Connect and immediately fire a concurrent tick() while handleConnection is awaiting Ball.find()
    const connectPromise = connectWsClient(`${baseWsUrl}?matchId=demo&since=0`);
    const tickPromise = matchSimulator.tick({
      type: 'four', batRuns: 4, extras: 0, extraType: null, isLegal: true, isWicket: false,
    });

    const [{ ws, received }] = await Promise.all([connectPromise, tickPromise]);
    await waitForCount(received, 3);
    ws.close();

    expect(received.map((r) => r.seq)).toEqual([1, 2, 3]);
  });

  it('delivers every ball in order to 50 concurrent WebSocket clients under 1s latency', async () => {
    const CLIENT_COUNT = 50;
    const BALL_COUNT = 10;

    const clients = await Promise.all(
      Array.from({ length: CLIENT_COUNT }, () =>
        connectWsClient(`${baseWsUrl}?matchId=demo&since=0`)
      )
    );

    const emitTimestamps = new Map();
    for (let i = 0; i < BALL_COUNT; i++) {
      const sentAt = Date.now();
      const ball = await matchSimulator.tick({
        type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false,
      });
      emitTimestamps.set(ball.seq, sentAt);
    }

    await Promise.all(clients.map((c) => waitForCount(c.received, BALL_COUNT, 5000)));

    let maxLatencyMs = 0;
    const expectedSeqs = Array.from({ length: BALL_COUNT }, (_, i) => i + 1);

    for (const { ws, received } of clients) {
      expect(received.map((r) => r.seq)).toEqual(expectedSeqs);
      for (const item of received) {
        const latency = item.receivedAt - emitTimestamps.get(item.seq);
        if (latency > maxLatencyMs) maxLatencyMs = latency;
      }
      ws.close();
    }

    expect(maxLatencyMs).toBeLessThan(1000);
    console.log(`50-client WS test: 50/50 clients received 10/10 balls in order; max latency = ${maxLatencyMs}ms`);
  });
});

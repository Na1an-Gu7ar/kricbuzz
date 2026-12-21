import http from 'http';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import WebSocket from 'ws';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { Prediction } from '../src/models/Prediction.js';
import { ChatMessage } from '../src/models/ChatMessage.js';
import { ensureDemoMatch } from '../src/utils/seedDemoMatch.js';
import { wsManager } from '../src/websocket/wsServer.js';
import { matchSimulator } from '../src/simulator/matchSimulator.js';
import { scoreCompletedOver } from '../src/services/predictionScoring.js';
import { resetChatRateLimiter } from '../src/middleware/rateLimiter.js';

let mongod;
let app;
let httpServer;
let baseWsUrl;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());

  app = createApp();
  httpServer = http.createServer(app);
  wsManager.attach(httpServer);
  matchSimulator.configure({
    wsBroadcaster: wsManager,
    onOverCompleted: (matchId, innings, over) =>
      scoreCompletedOver(matchId, innings, over, wsManager),
  });

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  baseWsUrl = `ws://127.0.0.1:${httpServer.address().port}/ws`;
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
  resetChatRateLimiter();
  await Promise.all([
    User.deleteMany({}),
    Match.deleteMany({}),
    Ball.deleteMany({}),
    Prediction.deleteMany({}),
    ChatMessage.deleteMany({}),
  ]);
  await ensureDemoMatch();
  await Match.updateOne({ matchId: 'demo' }, { $set: { isSimulating: true } });
});

async function signupFan(name, email) {
  const res = await request(app).post('/api/auth/signup').send({
    name,
    email,
    password: 'securepassword',
  });
  return res.body;
}

describe('Phase 4: Predictions, Leaderboard & Moderated Fan Chat', () => {
  it('prevents duplicate predictions and locks predictions once an over starts', async () => {
    const fan = await signupFan('Fan One', 'fan1@example.com');

    // Over 1 has not started yet (legalBalls = 0) -> allowed
    const okRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(okRes.status).toBe(201);

    // Duplicate prediction for same innings + over -> 409
    const dupRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(dupRes.status).toBe(409);

    // Bowl 1 ball in over 1 -> over 1 is now locked, over 2 is still open
    await matchSimulator.tick({
      type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false,
    });

    const fan2 = await signupFan('Fan Two', 'fan2@example.com');
    const lockedRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2.token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(lockedRes.status).toBe(409);
  });

  it('scores exact (10), adjacent (3), and miss (0) predictions including extras and updates leaderboard', async () => {
    const exactFan = await signupFan('Exact Fan', 'exact@example.com');
    const adjFan = await signupFan('Adjacent Fan', 'adj@example.com');
    const missFan = await signupFan('Miss Fan', 'miss@example.com');

    // Predictions for innings 1, over 1:
    // Actual runs will be: 4 + 1(wide) + 2 + 0 + 0 + 1 + 0 = 8 runs -> bucket '6-10'
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${exactFan.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' }); // exact -> 10 pts

    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${adjFan.token}`)
      .send({ innings: 1, over: 1, bucket: '11+' }); // adjacent -> 3 pts

    // Wait: '0-5' is also adjacent to '6-10', so to test 0 pts let's predict over 2 as '11+' when over 2 scores 2 runs ('0-5')
    await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${missFan.token}`)
      .send({ innings: 1, over: 2, bucket: '11+' }); // 2 runs ('0-5') vs '11+' -> 0 pts

    // Complete over 1 (8 runs including 1 wide)
    await matchSimulator.tick({ type: 'four', batRuns: 4, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'wide', batRuns: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false });
    await matchSimulator.tick({ type: 'double', batRuns: 2, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false });

    // Complete over 2 (2 runs total -> '0-5')
    await matchSimulator.tick({ type: 'double', batRuns: 2, extras: 0, extraType: null, isLegal: true, isWicket: false });
    for (let i = 0; i < 5; i++) {
      await matchSimulator.tick({ type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false });
    }

    // Give async onOverCompleted callbacks a brief moment to finish
    await new Promise((r) => setTimeout(r, 150));

    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard.map((u) => ({ name: u.name, pts: u.totalPoints }))).toEqual([
      { name: 'Exact Fan', pts: 10 },
      { name: 'Adjacent Fan', pts: 3 },
      { name: 'Miss Fan', pts: 0 },
    ]);
  });

  it('persists and broadcasts accepted chat messages, rejects abusive content (422), and rate limits >5 msgs/10s (429)', async () => {
    const moderatorTestFan = await signupFan('Mod Fan', 'modfan@example.com');
    const fan = await signupFan('Chat Fan', 'chat@example.com');

    // Connect WS client to verify real-time chat broadcast
    const ws = new WebSocket(`${baseWsUrl}?matchId=demo&since=0`);
    const wsEvents = [];
    await new Promise((resolve) => ws.once('open', resolve));
    ws.on('message', (raw) => {
      wsEvents.push(JSON.parse(String(raw)));
    });

    // Abusive message -> 422 and NOT persisted or broadcast
    const abusiveRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${moderatorTestFan.token}`)
      .send({ text: 'You are a fucking idiot!' });
    expect(abusiveRes.status).toBe(422);

    // 5 valid cricket banter messages -> all 201
    for (let i = 1; i <= 5; i++) {
      const okRes = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fan.token}`)
        .send({ text: `What a brilliant shot #${i}!` });
      expect(okRes.status).toBe(201);
      expect(okRes.body.message.userName).toBe('Chat Fan');
    }

    // 6th message within 10s -> 429
    const rateLimitedRes = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan.token}`)
      .send({ text: 'One more message too fast!' });
    expect(rateLimitedRes.status).toBe(429);

    await new Promise((r) => setTimeout(r, 100));
    ws.close();

    const chatBroadcasts = wsEvents.filter((e) => e.type === 'chat');
    expect(chatBroadcasts).toHaveLength(5);
    expect(await ChatMessage.countDocuments({ matchId: 'demo' })).toBe(5);
  });
});

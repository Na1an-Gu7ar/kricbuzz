import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { Prediction } from '../src/models/Prediction.js';
import { ChatMessage } from '../src/models/ChatMessage.js';
import { ensureDemoMatch } from '../src/utils/seedDemoMatch.js';

let mongod;
let app;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());
  app = createApp();
});

afterAll(async () => {
  await disconnectDB();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Match.deleteMany({}),
    Ball.deleteMany({}),
    Prediction.deleteMany({}),
    ChatMessage.deleteMany({}),
  ]);
  await ensureDemoMatch();
});

describe('Phase 2: Backend Foundation & REST Contracts', () => {
  it('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup creates a fan user, hashes password, and ignores client role', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Test Fan',
      email: 'fan@example.com',
      password: 'securepassword',
      role: 'admin', // Attempted privilege escalation must be ignored
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({
      name: 'Test Fan',
      email: 'fan@example.com',
      role: 'fan',
    });
    expect(res.body.user._id).toBeTypeOf('string');

    const dbUser = await User.findOne({ email: 'fan@example.com' }).select('+passwordHash');
    expect(dbUser.passwordHash).not.toBe('securepassword');
    expect(await bcrypt.compare('securepassword', dbUser.passwordHash)).toBe(true);
  });

  it('POST /api/auth/signup rejects duplicate email with 409', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Fan One',
      email: 'dup@example.com',
      password: 'securepassword',
    });

    const res = await request(app).post('/api/auth/signup').send({
      name: 'Fan Two',
      email: 'dup@example.com',
      password: 'securepassword',
    });

    expect(res.status).toBe(409);
  });

  it('POST /api/auth/login succeeds with valid credentials and fails with invalid credentials', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Test Fan',
      email: 'login@example.com',
      password: 'securepassword',
    });

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'securepassword',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.token).toBeTypeOf('string');
    expect(okRes.body.user.email).toBe('login@example.com');

    const badRes = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'wrongpassword',
    });
    expect(badRes.status).toBe(401);
  });

  it('enforces authentication and admin-only access on /api/matches/:id/simulate', async () => {
    // Unauthenticated -> 401
    const unauthRes = await request(app)
      .post('/api/matches/demo/simulate')
      .send({ action: 'stop' });
    expect(unauthRes.status).toBe(401);

    // Regular fan -> 403
    const signupRes = await request(app).post('/api/auth/signup').send({
      name: 'Regular Fan',
      email: 'regular@example.com',
      password: 'securepassword',
    });
    const fanRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${signupRes.body.token}`)
      .send({ action: 'stop' });
    expect(fanRes.status).toBe(403);

    // Admin user -> 200
    const passwordHash = await bcrypt.hash('adminpassword', 10);
    await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      passwordHash,
      role: 'admin',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'adminpassword',
    });

    const adminRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({ action: 'stop' });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.isSimulating).toBe(false);
  });

  it('GET /api/matches returns demo match and GET /api/matches/demo/balls?since=1 returns ascending balls', async () => {
    const matchesRes = await request(app).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches.some((m) => m.matchId === 'demo')).toBe(true);

    await Ball.create([
      {
        matchId: 'demo',
        seq: 1,
        innings: 1,
        over: 1,
        ball: 1,
        batter: 'R. Sharma',
        bowler: 'D. Chahar',
        runs: 1,
        batRuns: 1,
        extras: 0,
        isLegal: true,
        totalRuns: 1,
        scoreAfter: 1,
        wicketsAfter: 0,
        oversAfter: '0.1',
      },
      {
        matchId: 'demo',
        seq: 3,
        innings: 1,
        over: 1,
        ball: 3,
        batter: 'R. Sharma',
        bowler: 'D. Chahar',
        runs: 4,
        batRuns: 4,
        extras: 0,
        isLegal: true,
        totalRuns: 4,
        scoreAfter: 5,
        wicketsAfter: 0,
        oversAfter: '0.3',
      },
      {
        matchId: 'demo',
        seq: 2,
        innings: 1,
        over: 1,
        ball: 2,
        batter: 'I. Kishan',
        bowler: 'D. Chahar',
        runs: 0,
        batRuns: 0,
        extras: 0,
        isLegal: true,
        totalRuns: 0,
        scoreAfter: 1,
        wicketsAfter: 0,
        oversAfter: '0.2',
      },
    ]);

    const ballsRes = await request(app).get('/api/matches/demo/balls?since=1');
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls.map((b) => b.seq)).toEqual([2, 3]);
  });
});

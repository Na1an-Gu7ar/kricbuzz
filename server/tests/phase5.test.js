import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Match } from '../src/models/Match.js';
import { Ball } from '../src/models/Ball.js';
import { ensureDemoMatch } from '../src/utils/seedDemoMatch.js';
import { matchSimulator } from '../src/simulator/matchSimulator.js';
import { generateAsyncCommentary } from '../src/ai/commentaryService.js';
import { computeMatchStats } from '../src/services/matchStats.js';

let mongod;
let app;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());
  app = createApp();
});

afterAll(async () => {
  await matchSimulator.stop();
  await disconnectDB();
  if (mongod) await mongod.stop();
});

beforeEach(async () => {
  await matchSimulator.stop();
  await Promise.all([Match.deleteMany({}), Ball.deleteMany({})]);
  await ensureDemoMatch();
  await Match.updateOne({ matchId: 'demo' }, { $set: { isSimulating: true } });
});

describe('Phase 5: AI Commentary & Grounded Ask the Match', () => {
  it('generates commentary asynchronously without blocking simulator tick', async () => {
    const ball = await matchSimulator.tick({
      type: 'six', batRuns: 6, extras: 0, extraType: null, isLegal: true, isWicket: false,
    });
    expect(ball.commentaryStatus).toBe('pending');
    expect(ball.commentary).toContain('SIX!');

    const match = await Match.findOne({ matchId: 'demo' }).lean();
    const res = await generateAsyncCommentary(ball, match);
    expect(['ready', 'fallback']).toContain(res.status);

    const updated = await Ball.findById(ball._id).lean();
    expect(updated.commentaryStatus).toBe(res.status);
  });

  it('computes verified match stats and answers cricket questions accurately while refusing out-of-scope questions', async () => {
    // Bowl 4 deliveries: R. Sharma scores 4 + 6 = 10; I. Kishan scores 1; 1 wicket
    await matchSimulator.tick({ type: 'four', batRuns: 4, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'six', batRuns: 6, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false });
    await matchSimulator.tick({ type: 'wicket', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, wicketType: 'bowled' });

    const stats = await computeMatchStats('demo');
    expect(stats.topScorer.name).toBe('R. Sharma');
    expect(stats.topScorer.runs).toBe(11);
    expect(stats.topBowler.name).toBe('D. Chahar');
    expect(stats.topBowler.wickets).toBe(1);
    expect(stats.currentScore.runs).toBe(11);
    expect(stats.currentScore.wickets).toBe(1);
    expect(stats.currentScore.overs).toBe('0.4');

    const topRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(topRes.status).toBe(200);
    expect(topRes.body.answer).toContain('R. Sharma');
    expect(topRes.body.answer).toContain('11');

    const scoreRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the current match score?' });
    expect(scoreRes.status).toBe(200);
    expect(scoreRes.body.answer).toContain('11/1');

    const refuseRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the weather forecast in London tomorrow?' });
    expect(refuseRes.status).toBe(200);
    expect(refuseRes.body.answer.toLowerCase()).toContain('not available');
  });
});

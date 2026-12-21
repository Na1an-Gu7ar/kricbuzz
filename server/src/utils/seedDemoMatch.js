import { Match } from '../models/Match.js';

export const DEMO_MATCH_DEFAULTS = {
  matchId: 'demo',
  title: 'Mumbai Strikers vs Chennai Royals — T20 Live',
  teamA: { name: 'Mumbai Strikers', shortName: 'MS' },
  teamB: { name: 'Chennai Royals', shortName: 'CR' },
  status: 'live',
  oversLimit: 20,
  currentInnings: 1,
  targetScore: null,
  innings1: {
    battingTeam: 'Mumbai Strikers',
    bowlingTeam: 'Chennai Royals',
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    currentStriker: 'R. Sharma',
    currentNonStriker: 'I. Kishan',
    currentBowler: 'D. Chahar',
  },
  innings2: {
    battingTeam: 'Chennai Royals',
    bowlingTeam: 'Mumbai Strikers',
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    currentStriker: 'R. Gaikwad',
    currentNonStriker: 'D. Conway',
    currentBowler: 'J. Bumrah',
  },
  resultText: '',
  lastSeq: 0,
  isSimulating: true,
};

export async function ensureDemoMatch() {
  const existing = await Match.findOne({ matchId: 'demo' });
  if (existing) return existing;

  // Use upsert with $setOnInsert so concurrent calls on startup are idempotent
  return Match.findOneAndUpdate(
    { matchId: 'demo' },
    { $setOnInsert: DEMO_MATCH_DEFAULTS },
    { upsert: true, new: true }
  );
}

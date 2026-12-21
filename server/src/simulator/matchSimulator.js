import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { DEMO_MATCH_DEFAULTS, ensureDemoMatch } from '../utils/seedDemoMatch.js';

const TEAM_A_LINEUP = [
  'R. Sharma',
  'I. Kishan',
  'S. Yadav',
  'T. Varma',
  'H. Pandya',
  'T. David',
  'R. Shepherd',
  'P. Chawla',
  'G. Coetzee',
  'J. Bumrah',
  'A. Madhwal',
];

const TEAM_A_BOWLERS = ['J. Bumrah', 'G. Coetzee', 'H. Pandya', 'P. Chawla', 'A. Madhwal'];

const TEAM_B_LINEUP = [
  'R. Gaikwad',
  'D. Conway',
  'A. Rahane',
  'S. Dube',
  'R. Jadeja',
  'MS Dhoni',
  'M. Ali',
  'D. Chahar',
  'M. Theekshana',
  'M. Pathirana',
  'T. Deshpande',
];

const TEAM_B_BOWLERS = ['D. Chahar', 'T. Deshpande', 'R. Jadeja', 'M. Theekshana', 'M. Pathirana'];

const WICKET_TYPES = ['bowled', 'caught', 'lbw', 'runout', 'stumped'];

export function formatOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function pickWeightedOutcome() {
  const r = Math.random();
  if (r < 0.30) return { type: 'dot', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.62) return { type: 'single', batRuns: 1, extras: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.74) return { type: 'double', batRuns: 2, extras: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.77) return { type: 'triple', batRuns: 3, extras: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.87) return { type: 'four', batRuns: 4, extras: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.92) return { type: 'six', batRuns: 6, extras: 0, extraType: null, isLegal: true, isWicket: false };
  if (r < 0.95) return { type: 'wide', batRuns: 0, extras: 1, extraType: 'wide', isLegal: false, isWicket: false };
  if (r < 0.97) return { type: 'noball', batRuns: 1, extras: 1, extraType: 'noball', isLegal: false, isWicket: false };
  const wicketType = WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)];
  return { type: 'wicket', batRuns: 0, extras: 0, extraType: null, isLegal: true, isWicket: true, wicketType };
}

function buildFallbackCommentary(ball) {
  if (ball.isWicket) {
    return `WICKET! ${ball.batter} is ${ball.wicketType} off ${ball.bowler}!`;
  }
  if (ball.extraType === 'wide') {
    return `Wide ball signalled against ${ball.bowler}, ${ball.extras} extra run.`;
  }
  if (ball.extraType === 'noball') {
    return `No-ball by ${ball.bowler}! ${ball.totalRuns} runs added to the total.`;
  }
  if (ball.batRuns === 6) {
    return `SIX! ${ball.batter} launches ${ball.bowler} into the stands!`;
  }
  if (ball.batRuns === 4) {
    return `FOUR! ${ball.batter} finds the boundary off ${ball.bowler}.`;
  }
  if (ball.totalRuns === 0) {
    return `Dot ball — ${ball.bowler} keeps it tight to ${ball.batter}.`;
  }
  return `${ball.batter} takes ${ball.totalRuns} run${ball.totalRuns > 1 ? 's' : ''} off ${ball.bowler}.`;
}

class MatchSimulator {
  constructor() {
    this.timer = null;
    this.isTicking = false;
    this.isRunning = false;
    this.intervalMs = 2500;
    this.completedPauseTicks = 0;
    this.onBallCreated = null;
    this.onOverCompleted = null;
    this.wsBroadcaster = null;
  }

  configure({ wsBroadcaster, onBallCreated, onOverCompleted, intervalMs } = {}) {
    if (wsBroadcaster) this.wsBroadcaster = wsBroadcaster;
    if (onBallCreated) this.onBallCreated = onBallCreated;
    if (onOverCompleted) this.onOverCompleted = onOverCompleted;
    if (intervalMs) this.intervalMs = intervalMs;
  }

  async syncSequenceCounter(matchId = 'demo') {
    const [match, latestBall] = await Promise.all([
      ensureDemoMatch(),
      Ball.findOne({ matchId }).sort({ seq: -1 }).lean(),
    ]);
    const maxBallSeq = latestBall?.seq ?? 0;
    if (match.lastSeq < maxBallSeq) {
      await Match.updateOne({ matchId }, { $set: { lastSeq: maxBallSeq } });
    }
  }

  async start() {
    if (this.isRunning) return;
    await this.syncSequenceCounter('demo');
    await Match.updateOne({ matchId: 'demo' }, { $set: { isSimulating: true } });

    this.isRunning = true;
    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        console.error('Simulator tick error:', err);
      });
    }, this.intervalMs);
  }

  async stop() {
    this.isRunning = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    await Match.updateOne({ matchId: 'demo' }, { $set: { isSimulating: false } });
  }

  async reset() {
    // Keep lastSeq monotonically increasing so reconnecting clients never see duplicate/lower seqs
    const match = await ensureDemoMatch();
    const preservedSeq = match.lastSeq;
    await Match.updateOne(
      { matchId: 'demo' },
      {
        $set: {
          status: 'live',
          currentInnings: 1,
          targetScore: null,
          resultText: '',
          innings1: DEMO_MATCH_DEFAULTS.innings1,
          innings2: DEMO_MATCH_DEFAULTS.innings2,
          lastSeq: preservedSeq,
        },
      }
    );
    this.completedPauseTicks = 0;
  }

  async tick(forcedOutcome = null) {
    if (this.isTicking) return null;
    this.isTicking = true;

    try {
      const match = await ensureDemoMatch();
      if (!match.isSimulating && !forcedOutcome) {
        return null;
      }

      if (match.status === 'completed') {
        this.completedPauseTicks += 1;
        if (this.completedPauseTicks >= 3) {
          await this.reset();
        }
        return null;
      }

      const inningsNum = match.currentInnings;
      const inningsKey = inningsNum === 1 ? 'innings1' : 'innings2';
      const inn = match[inningsKey];

      const battingLineup = inningsNum === 1 ? TEAM_A_LINEUP : TEAM_B_LINEUP;
      const bowlingLineup = inningsNum === 1 ? TEAM_B_BOWLERS : TEAM_A_BOWLERS;

      const legalBallsBefore = inn.legalBalls;
      const overNumber = Math.floor(legalBallsBefore / 6) + 1;
      const outcome = forcedOutcome || pickWeightedOutcome();

      const totalRuns = outcome.batRuns + outcome.extras;
      const newLegalBalls = outcome.isLegal ? legalBallsBefore + 1 : legalBallsBefore;
      const ballInOver = outcome.isLegal
        ? ((newLegalBalls - 1) % 6) + 1
        : (legalBallsBefore % 6) + 1;

      const newRuns = inn.runs + totalRuns;
      const newWickets = outcome.isWicket ? inn.wickets + 1 : inn.wickets;
      const oversAfter = formatOvers(newLegalBalls);

      const batter = inn.currentStriker || battingLineup[0];
      const nonStriker = inn.currentNonStriker || battingLineup[1];
      const bowler = inn.currentBowler || bowlingLineup[0];

      // Determine next striker/non-striker/bowler for match state
      let nextStriker = batter;
      let nextNonStriker = nonStriker;
      let nextBowler = bowler;

      if (outcome.isWicket) {
        const nextBatterIndex = newWickets + 1;
        nextStriker = battingLineup[nextBatterIndex] || `Batter ${nextBatterIndex + 1}`;
      } else if ((outcome.batRuns + (outcome.extraType === 'bye' || outcome.extraType === 'legbye' ? outcome.extras : 0)) % 2 === 1) {
        nextStriker = nonStriker;
        nextNonStriker = batter;
      }

      const overCompleted = outcome.isLegal && newLegalBalls > 0 && newLegalBalls % 6 === 0;
      if (overCompleted) {
        // Rotate strike and bowler at the end of the over
        [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
        const nextBowlerIdx = Math.floor(newLegalBalls / 6) % bowlingLineup.length;
        nextBowler = bowlingLineup[nextBowlerIdx];
      }

      // Check innings/match transition
      let nextStatus = match.status;
      let nextInnings = inningsNum;
      let nextTargetScore = match.targetScore;
      let nextResultText = match.resultText;

      const maxBalls = match.oversLimit * 6;
      const allOut = newWickets >= 10;
      const oversFinished = newLegalBalls >= maxBalls;

      if (inningsNum === 1 && (allOut || oversFinished)) {
        nextInnings = 2;
        nextTargetScore = newRuns + 1;
      } else if (inningsNum === 2) {
        if (match.targetScore && newRuns >= match.targetScore) {
          nextStatus = 'completed';
          nextResultText = `${inn.battingTeam} won by ${10 - newWickets} wickets`;
        } else if (allOut || oversFinished) {
          nextStatus = 'completed';
          if (match.targetScore && newRuns === match.targetScore - 1) {
            nextResultText = 'Match tied!';
          } else {
            const margin = (match.targetScore ? match.targetScore - 1 : 0) - newRuns;
            nextResultText = `${inn.bowlingTeam} won by ${margin} runs`;
          }
        }
      }

      // Atomically increment lastSeq in MongoDB and update match state
      const updatedMatch = await Match.findOneAndUpdate(
        { matchId: 'demo' },
        {
          $inc: { lastSeq: 1 },
          $set: {
            status: nextStatus,
            currentInnings: nextInnings,
            targetScore: nextTargetScore,
            resultText: nextResultText,
            [`${inningsKey}.runs`]: newRuns,
            [`${inningsKey}.wickets`]: newWickets,
            [`${inningsKey}.legalBalls`]: newLegalBalls,
            [`${inningsKey}.currentStriker`]: nextStriker,
            [`${inningsKey}.currentNonStriker`]: nextNonStriker,
            [`${inningsKey}.currentBowler`]: nextBowler,
          },
        },
        { new: true }
      );

      const seq = updatedMatch.lastSeq;

      const ballDoc = await Ball.create({
        matchId: 'demo',
        seq,
        innings: inningsNum,
        over: overNumber,
        ball: ballInOver,
        batter,
        nonStriker,
        bowler,
        runs: totalRuns,
        batRuns: outcome.batRuns,
        extras: outcome.extras,
        extraType: outcome.extraType,
        isLegal: outcome.isLegal,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType || null,
        totalRuns,
        scoreAfter: newRuns,
        wicketsAfter: newWickets,
        oversAfter,
        timestamp: new Date(),
        commentary: buildFallbackCommentary({
          batter,
          bowler,
          batRuns: outcome.batRuns,
          extras: outcome.extras,
          extraType: outcome.extraType,
          isWicket: outcome.isWicket,
          wicketType: outcome.wicketType,
          totalRuns,
        }),
        commentaryStatus: 'pending',
      });

      const ballObj = ballDoc.toObject();

      // Immediately broadcast ball to all connected WebSocket clients (<1s SLA)
      if (this.wsBroadcaster) {
        this.wsBroadcaster.broadcastBall('demo', ballObj, updatedMatch.toObject());
      }

      // Trigger prediction scoring if over completed (or innings ended mid-over)
      if ((overCompleted || allOut) && this.onOverCompleted) {
        this.onOverCompleted('demo', inningsNum, overNumber).catch((err) => {
          console.error('Over completion callback error:', err);
        });
      }

      // Trigger async AI commentary generation without blocking
      if (this.onBallCreated) {
        this.onBallCreated(ballObj, updatedMatch.toObject()).catch((err) => {
          console.error('Async commentary error:', err);
        });
      }

      return ballObj;
    } finally {
      this.isTicking = false;
    }
  }
}

// Singleton simulator instance
export const matchSimulator = new MatchSimulator();

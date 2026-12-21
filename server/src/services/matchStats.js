import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { formatOvers } from '../simulator/matchSimulator.js';

export async function computeMatchStats(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;

  const balls = await Ball.find({ matchId }).sort({ seq: 1 }).lean();

  const battersMap = new Map();
  const bowlersMap = new Map();

  for (const b of balls) {
    // Batting stats
    if (!battersMap.has(b.batter)) {
      battersMap.set(b.batter, {
        name: b.batter,
        innings: b.innings,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
      });
    }
    const bat = battersMap.get(b.batter);
    bat.runs += b.batRuns || 0;
    if (b.extraType !== 'wide') {
      bat.ballsFaced += 1;
    }
    if (b.batRuns === 4) bat.fours += 1;
    if (b.batRuns === 6) bat.sixes += 1;
    if (b.isWicket) bat.isOut = true;

    // Bowling stats
    if (!bowlersMap.has(b.bowler)) {
      bowlersMap.set(b.bowler, {
        name: b.bowler,
        innings: b.innings,
        wickets: 0,
        runsConceded: 0,
        legalBalls: 0,
      });
    }
    const bowl = bowlersMap.get(b.bowler);
    // Byes/legbyes don't count against bowler runs conceded, wides/noballs/batRuns do
    const bowlerRuns =
      b.extraType === 'bye' || b.extraType === 'legbye'
        ? 0
        : (b.batRuns || 0) + (b.extras || 0);
    bowl.runsConceded += bowlerRuns;
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket && b.wicketType !== 'runout') {
      bowl.wickets += 1;
    }
  }

  const batters = Array.from(battersMap.values()).map((b) => ({
    ...b,
    strikeRate:
      b.ballsFaced > 0 ? Number(((b.runs / b.ballsFaced) * 100).toFixed(1)) : 0,
  }));

  const bowlers = Array.from(bowlersMap.values()).map((bw) => ({
    ...bw,
    overs: formatOvers(bw.legalBalls),
    economy:
      bw.legalBalls > 0
        ? Number((bw.runsConceded / (bw.legalBalls / 6)).toFixed(2))
        : 0,
  }));

  const topScorer =
    batters.length > 0
      ? [...batters].sort((a, b) => b.runs - a.runs || a.ballsFaced - b.ballsFaced)[0]
      : null;

  const topBowler =
    bowlers.length > 0
      ? [...bowlers].sort(
          (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
        )[0]
      : null;

  const activeInnings = match.currentInnings === 1 ? match.innings1 : match.innings2;
  const activeLegalBalls = activeInnings?.legalBalls ?? 0;
  const activeRuns = activeInnings?.runs ?? 0;
  const currentRunRate =
    activeLegalBalls > 0
      ? Number((activeRuns / (activeLegalBalls / 6)).toFixed(2))
      : 0;

  // Last over summary
  const latestBall = balls[balls.length - 1] || null;
  let lastOverSummary = null;
  if (latestBall) {
    const lastOverBalls = balls.filter(
      (b) => b.innings === latestBall.innings && b.over === latestBall.over
    );
    lastOverSummary = {
      innings: latestBall.innings,
      over: latestBall.over,
      runs: lastOverBalls.reduce((s, b) => s + (b.totalRuns ?? b.runs ?? 0), 0),
      wickets: lastOverBalls.filter((b) => b.isWicket).length,
      deliveries: lastOverBalls.map((b) =>
        b.isWicket
          ? 'W'
          : b.extraType
          ? `${b.totalRuns}${b.extraType === 'wide' ? 'wd' : 'nb'}`
          : String(b.totalRuns)
      ),
    };
  }

  return {
    matchId: match.matchId,
    title: match.title,
    status: match.status,
    currentInnings: match.currentInnings,
    targetScore: match.targetScore,
    resultText: match.resultText,
    totalDeliveriesRecorded: balls.length,
    currentScore: {
      battingTeam: activeInnings?.battingTeam,
      bowlingTeam: activeInnings?.bowlingTeam,
      runs: activeRuns,
      wickets: activeInnings?.wickets ?? 0,
      overs: formatOvers(activeLegalBalls),
      runRate: currentRunRate,
      currentStriker: activeInnings?.currentStriker,
      currentNonStriker: activeInnings?.currentNonStriker,
      currentBowler: activeInnings?.currentBowler,
    },
    innings1: {
      battingTeam: match.innings1.battingTeam,
      runs: match.innings1.runs,
      wickets: match.innings1.wickets,
      overs: formatOvers(match.innings1.legalBalls),
    },
    innings2: {
      battingTeam: match.innings2.battingTeam,
      runs: match.innings2.runs,
      wickets: match.innings2.wickets,
      overs: formatOvers(match.innings2.legalBalls),
    },
    topScorer,
    topBowler,
    batters,
    bowlers,
    lastOverSummary,
  };
}

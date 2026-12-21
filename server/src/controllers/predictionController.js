import { Match } from '../models/Match.js';
import { Prediction } from '../models/Prediction.js';
import { AppError } from '../utils/AppError.js';
import { ensureDemoMatch } from '../utils/seedDemoMatch.js';

export function isOverLocked(match, innings, over) {
  if (match.status === 'completed') return true;
  if (innings < match.currentInnings) return true;
  if (innings > match.currentInnings) return false;

  const inningsState = innings === 1 ? match.innings1 : match.innings2;
  const legalBalls = inningsState?.legalBalls ?? 0;
  // Once any ball is bowled in over N (legalBalls >= (N - 1) * 6 + 1), over N has started.
  // Actually, even simpler: when legalBalls >= (over - 1) * 6 and over === currentOverInProgress,
  // if legalBalls > (over - 1) * 6, over has started. What if legalBalls === (over - 1) * 6?
  // Over `over` is the upcoming over about to start (0 balls bowled in it yet), so it's still open!
  // Once at least 1 legal ball (or any ball) is bowled in `over`, legalBalls > (over - 1) * 6 -> locked.
  return legalBalls > (over - 1) * 6;
}

export async function createPrediction(req, res, next) {
  try {
    const { id } = req.params;
    const { innings, over, bucket } = req.body;

    if (id === 'demo') {
      await ensureDemoMatch();
    }

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      throw new AppError(`Match '${id}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    if (over > match.oversLimit) {
      throw new AppError(
        `Over must be between 1 and ${match.oversLimit}`,
        400,
        'INVALID_OVER'
      );
    }

    if (isOverLocked(match, innings, over)) {
      throw new AppError(
        `Predictions are locked for innings ${innings}, over ${over}`,
        409,
        'PREDICTION_LOCKED'
      );
    }

    const prediction = await Prediction.create({
      matchId: id,
      userId: req.user._id,
      innings,
      over,
      bucket,
      status: 'pending',
    });

    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
}

export async function getMyPredictions(req, res, next) {
  try {
    const { id } = req.params;
    const predictions = await Prediction.find({
      matchId: id,
      userId: req.user._id,
    })
      .sort({ innings: 1, over: 1 })
      .lean();

    res.status(200).json({ predictions });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(req, res, next) {
  try {
    const { id } = req.params;

    const leaderboard = await Prediction.aggregate([
      { $match: { matchId: id } },
      {
        $group: {
          _id: '$userId',
          totalPoints: { $sum: { $ifNull: ['$points', 0] } },
          totalPredictions: { $sum: 1 },
          scoredPredictions: {
            $sum: { $cond: [{ $eq: ['$status', 'scored'] }, 1, 0] },
          },
          exactHits: {
            $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          _id: 0,
          userId: { $toString: '$_id' },
          name: '$user.name',
          totalPoints: 1,
          totalPredictions: 1,
          scoredPredictions: 1,
          exactHits: 1,
        },
      },
      { $sort: { totalPoints: -1, exactHits: -1, name: 1 } },
    ]);

    res.status(200).json({ leaderboard });
  } catch (err) {
    next(err);
  }
}

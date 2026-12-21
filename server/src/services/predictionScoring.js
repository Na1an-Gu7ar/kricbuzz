import { Ball } from '../models/Ball.js';
import { Prediction } from '../models/Prediction.js';

const BUCKETS = ['0-5', '6-10', '11+'];

export function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(predictedBucket, actualRuns) {
  const actualBucket = getBucketForRuns(actualRuns);
  const predIdx = BUCKETS.indexOf(predictedBucket);
  const actualIdx = BUCKETS.indexOf(actualBucket);

  if (predIdx === -1 || actualIdx === -1) return 0;
  const diff = Math.abs(predIdx - actualIdx);

  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export async function scoreCompletedOver(matchId, innings, over, wsBroadcaster = null) {
  const pending = await Prediction.find({
    matchId,
    innings,
    over,
    status: 'pending',
  });

  if (pending.length === 0) {
    return { scoredCount: 0, actualRuns: null };
  }

  // Sum all runs (batRuns + extras) from stored balls in this over
  const overBalls = await Ball.find({ matchId, innings, over }).lean();
  const actualRuns = overBalls.reduce((sum, b) => sum + (b.totalRuns ?? b.runs ?? 0), 0);

  const bulkOps = pending.map((pred) => {
    const points = calculatePredictionPoints(pred.bucket, actualRuns);
    return {
      updateOne: {
        filter: { _id: pred._id, status: 'pending' },
        update: {
          $set: {
            status: 'scored',
            points,
            actualRuns,
          },
        },
      },
    };
  });

  await Prediction.bulkWrite(bulkOps);

  if (wsBroadcaster) {
    wsBroadcaster.broadcastEvent(matchId, {
      type: 'leaderboard_update',
      matchId,
      innings,
      over,
      actualRuns,
    });
  }

  return { scoredCount: pending.length, actualRuns };
}

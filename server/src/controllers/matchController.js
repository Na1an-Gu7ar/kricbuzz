import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { ensureDemoMatch } from '../utils/seedDemoMatch.js';
import { AppError } from '../utils/AppError.js';

export async function listMatches(_req, res, next) {
  try {
    await ensureDemoMatch();
    const matches = await Match.find().sort({ createdAt: 1 }).lean();
    res.status(200).json({ matches });
  } catch (err) {
    next(err);
  }
}

export async function getMatchById(req, res, next) {
  try {
    const { id } = req.params;
    if (id === 'demo') {
      await ensureDemoMatch();
    }
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      throw new AppError(`Match '${id}' not found`, 404, 'MATCH_NOT_FOUND');
    }
    res.status(200).json({ match });
  } catch (err) {
    next(err);
  }
}

export async function getMatchBalls(req, res, next) {
  try {
    const { id } = req.params;
    const since = req.validatedQuery?.since ?? 0;

    if (id === 'demo') {
      await ensureDemoMatch();
    }

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      throw new AppError(`Match '${id}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    const balls = await Ball.find({
      matchId: id,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean();

    res.status(200).json({ balls });
  } catch (err) {
    next(err);
  }
}

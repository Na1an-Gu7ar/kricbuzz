import { Match } from '../models/Match.js';
import { AppError } from '../utils/AppError.js';
import { ensureDemoMatch } from '../utils/seedDemoMatch.js';

export async function askMatch(req, res, next) {
  try {
    const { id } = req.params;
    const { question } = req.body;

    if (id === 'demo') {
      await ensureDemoMatch();
    }

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      throw new AppError(`Match '${id}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    // Phase 5 will replace this with verified DB stats calculation + Gemini grounded answering
    const inningsState = match.currentInnings === 1 ? match.innings1 : match.innings2;
    const overs = `${Math.floor((inningsState?.legalBalls || 0) / 6)}.${(inningsState?.legalBalls || 0) % 6}`;
    res.status(200).json({
      answer: `${match.title} — Current score: ${inningsState?.battingTeam} ${inningsState?.runs ?? 0}/${inningsState?.wickets ?? 0} in ${overs} overs. (Question received: "${question}")`,
    });
  } catch (err) {
    next(err);
  }
}

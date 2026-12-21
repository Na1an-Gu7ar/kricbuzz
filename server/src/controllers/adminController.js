import { Match } from '../models/Match.js';
import { AppError } from '../utils/AppError.js';
import { ensureDemoMatch } from '../utils/seedDemoMatch.js';
import { matchSimulator } from '../simulator/matchSimulator.js';

// In-process lock to prevent concurrent admin simulation commands from corrupting state
let simulationCommandInFlight = false;

export async function simulateMatch(req, res, next) {
  if (simulationCommandInFlight) {
    return next(
      new AppError(
        'Another simulation command is currently in progress',
        409,
        'SIMULATION_BUSY'
      )
    );
  }

  simulationCommandInFlight = true;
  try {
    const { id } = req.params;
    const { action } = req.body;

    if (id === 'demo') {
      await ensureDemoMatch();
    }

    const match = await Match.findOne({ matchId: id });
    if (!match) {
      throw new AppError(`Match '${id}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    let ball = null;
    if (id === 'demo') {
      if (action === 'start') {
        await matchSimulator.start();
      } else if (action === 'stop') {
        await matchSimulator.stop();
      } else if (action === 'reset') {
        await matchSimulator.reset();
      } else if (action === 'step') {
        ball = await matchSimulator.tick({
          type: 'single',
          batRuns: 1,
          extras: 0,
          extraType: null,
          isLegal: true,
          isWicket: false,
        });
      }
    } else {
      if (action === 'start') match.isSimulating = true;
      if (action === 'stop') match.isSimulating = false;
      await match.save();
    }

    const refreshed = await Match.findOne({ matchId: id }).lean();
    res.status(200).json({
      matchId: refreshed.matchId,
      action,
      isSimulating: refreshed.isSimulating,
      status: refreshed.status,
      lastSeq: refreshed.lastSeq,
      ...(ball ? { ball } : {}),
    });
  } catch (err) {
    next(err);
  } finally {
    simulationCommandInFlight = false;
  }
}

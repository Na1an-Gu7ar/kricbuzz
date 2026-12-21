import { ensureDemoMatch } from '../utils/seedDemoMatch.js';
import { answerMatchQuestion } from '../ai/askMatchService.js';

export async function askMatch(req, res, next) {
  try {
    const { id } = req.params;
    const { question } = req.body;

    if (id === 'demo') {
      await ensureDemoMatch();
    }

    const result = await answerMatchQuestion(id, question);
    res.status(200).json({
      answer: result.answer,
    });
  } catch (err) {
    next(err);
  }
}

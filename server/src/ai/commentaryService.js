import { Ball } from '../models/Ball.js';
import { generateWithTimeout, isGeminiConfigured } from './geminiClient.js';

const COMMENTARY_SYSTEM_PROMPT = `You are a concise, energetic live cricket commentator.
Write EXACTLY ONE short sentence (max 22 words) of ball-by-ball commentary based ONLY on the JSON event provided.
Rules:
- Never invent player names, shot types not implied by runs, fielding positions, or match events not in the JSON.
- Mention the batter and bowler accurately.
- Return plain text only (no markdown, no quotes).`;

export async function generateAsyncCommentary(ball, match, wsBroadcaster = null) {
  if (!isGeminiConfigured()) {
    await Ball.updateOne(
      { _id: ball._id },
      { $set: { commentaryStatus: 'fallback' } }
    );
    return { status: 'fallback', commentary: ball.commentary };
  }

  try {
    const context = {
      innings: ball.innings,
      over: ball.over,
      ball: ball.ball,
      batter: ball.batter,
      bowler: ball.bowler,
      batRuns: ball.batRuns,
      extras: ball.extras,
      extraType: ball.extraType,
      totalRuns: ball.totalRuns,
      isWicket: ball.isWicket,
      wicketType: ball.wicketType,
      scoreAfter: `${ball.scoreAfter}/${ball.wicketsAfter}`,
      oversAfter: ball.oversAfter,
      battingTeam:
        ball.innings === 1
          ? match?.innings1?.battingTeam
          : match?.innings2?.battingTeam,
    };

    const aiText = await generateWithTimeout({
      systemInstruction: COMMENTARY_SYSTEM_PROMPT,
      contents: JSON.stringify(context),
      timeoutMs: 6000,
    });

    if (!aiText) {
      throw new Error('Empty commentary response');
    }

    await Ball.updateOne(
      { _id: ball._id },
      { $set: { commentary: aiText, commentaryStatus: 'ready' } }
    );

    if (wsBroadcaster) {
      wsBroadcaster.broadcastEvent(ball.matchId, {
        type: 'commentary',
        seq: ball.seq,
        commentary: aiText,
        commentaryStatus: 'ready',
      });
    }

    return { status: 'ready', commentary: aiText };
  } catch (err) {
    console.warn(`Async commentary fallback for seq ${ball.seq}:`, err.message);
    await Ball.updateOne(
      { _id: ball._id },
      { $set: { commentaryStatus: 'fallback' } }
    );
    return { status: 'fallback', commentary: ball.commentary };
  }
}

import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { computeMatchStats } from '../services/matchStats.js';
import { generateWithTimeout, isGeminiConfigured } from './geminiClient.js';

const ASK_MATCH_SYSTEM_PROMPT = `You are Krikbuzz Live's AI Match Assistant.
Answer the user's cricket question using ONLY the VERIFIED_MATCH_STATS JSON provided below.
Strict Rules:
1. NEVER invent or guess any player name, score, wicket, over, run rate, or event not present in VERIFIED_MATCH_STATS.
2. If the question cannot be answered from VERIFIED_MATCH_STATS (for example: weather, unrelated trivia, future predictions, or players/stats not in the data), politely refuse and state that this information is not available in the current match data.
3. Keep your answer concise, factual, and natural (1-3 sentences).`;

const SUPPORTED_CRICKET_KEYWORDS =
  /\b(score|runs?|wickets?|overs?|run rate|rr|top scorer|highest|most runs|bowler|most wickets|last over|recent|batter|batsman|striker|bowler|target|innings|who|how many|status|result|match|winning|team)\b/i;

function buildDeterministicFallbackAnswer(question, stats) {
  const q = question.toLowerCase();

  if (!SUPPORTED_CRICKET_KEYWORDS.test(q)) {
    return 'I can only answer questions using the verified live match statistics (scores, batters, bowlers, run rate, wickets, and recent overs). That information is not available in the current match data.';
  }

  if (stats.totalDeliveriesRecorded === 0) {
    return `No deliveries have been bowled yet in ${stats.title}. Current score is ${stats.currentScore.battingTeam} 0/0 (0.0 overs).`;
  }

  if (/\b(top scorer|highest|most runs|leading run)\b/i.test(q) && stats.topScorer) {
    const t = stats.topScorer;
    return `The top scorer is ${t.name} with ${t.runs} runs off ${t.ballsFaced} balls (${t.fours} fours, ${t.sixes} sixes, SR ${t.strikeRate}).`;
  }

  if (/\b(most wickets|top bowler|leading wicket|best bowler)\b/i.test(q) && stats.topBowler) {
    const bw = stats.topBowler;
    return `${bw.name} has taken the most wickets with ${bw.wickets} wicket${bw.wickets === 1 ? '' : 's'} for ${bw.runsConceded} runs in ${bw.overs} overs.`;
  }

  if (/\b(run rate|rr)\b/i.test(q)) {
    return `The current run rate for ${stats.currentScore.battingTeam} is ${stats.currentScore.runRate} runs per over (${stats.currentScore.runs}/${stats.currentScore.wickets} in ${stats.currentScore.overs} overs).`;
  }

  if (/\b(last over|recent over|previous over)\b/i.test(q) && stats.lastOverSummary) {
    const lo = stats.lastOverSummary;
    return `In innings ${lo.innings}, over ${lo.over}, ${lo.runs} runs were scored with ${lo.wickets} wicket${lo.wickets === 1 ? '' : 's'} (${lo.deliveries.join(', ')}).`;
  }

  if (/\b(wickets?)\b/i.test(q) && !/\b(bowler|most)\b/i.test(q)) {
    return `${stats.currentScore.wickets} wicket${stats.currentScore.wickets === 1 ? '' : 's'} have fallen in the current innings (${stats.currentScore.battingTeam} ${stats.currentScore.runs}/${stats.currentScore.wickets} in ${stats.currentScore.overs} overs).`;
  }

  // Check if a specific batter name is mentioned
  const matchedBatter = stats.batters.find((b) =>
    q.includes(b.name.toLowerCase()) || q.includes(b.name.split(' ').pop().toLowerCase())
  );
  if (matchedBatter) {
    return `${matchedBatter.name} has scored ${matchedBatter.runs} runs off ${matchedBatter.ballsFaced} balls (${matchedBatter.fours}x4, ${matchedBatter.sixes}x6).`;
  }

  // Default verified score summary
  return `${stats.currentScore.battingTeam} are ${stats.currentScore.runs}/${stats.currentScore.wickets} in ${stats.currentScore.overs} overs (run rate ${stats.currentScore.runRate}).`;
}

export async function answerMatchQuestion(matchId, question) {
  const stats = await computeMatchStats(matchId);
  if (!stats) {
    throw new AppError(`Match '${matchId}' not found`, 404, 'MATCH_NOT_FOUND');
  }

  if (!isGeminiConfigured()) {
    if (env.nodeEnv === 'production') {
      throw new AppError(
        'AI assistant service is currently unavailable',
        503,
        'AI_UNAVAILABLE'
      );
    }
    return {
      answer: buildDeterministicFallbackAnswer(question, stats),
      source: 'local-fallback',
    };
  }

  try {
    const prompt = `VERIFIED_MATCH_STATS:\n${JSON.stringify(stats, null, 2)}\n\nUSER_QUESTION: ${question}`;
    const answer = await generateWithTimeout({
      systemInstruction: ASK_MATCH_SYSTEM_PROMPT,
      contents: prompt,
      timeoutMs: 8000,
    });

    if (!answer) {
      throw new Error('Empty AI response');
    }

    return { answer, source: 'gemini' };
  } catch (err) {
    console.error('Ask the Match Gemini error:', err.message);
    throw new AppError(
      'AI assistant is temporarily unavailable. Please try again shortly.',
      503,
      'AI_UNAVAILABLE'
    );
  }
}

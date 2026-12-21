import { useState } from 'react';
import { Sparkles, Send, Loader2, AlertCircle } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'Which bowler has the most wickets?',
  'What happened in the last over?',
];

export function AskMatchPanel({ matchId }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const ask = async (qText) => {
    const q = qText.trim();
    if (!q || loading) return;

    setError('');
    setLoading(true);
    setQuestion('');

    try {
      const res = await api.post(`/matches/${matchId}/ask`, { question: q });
      setHistory((prev) => [
        ...prev,
        { id: Date.now(), question: q, answer: res.data.answer },
      ]);
    } catch (err) {
      setError(getErrorMessage(err, 'AI assistant is currently unavailable.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    ask(question);
  };

  return (
    <section
      aria-label="Ask the Match AI Assistant"
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 flex flex-col"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Ask the Match</h2>
        </div>
        <span className="text-[11px] text-slate-400">Grounded in Live Stats</span>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {SUGGESTED_QUESTIONS.map((sq) => (
          <button
            key={sq}
            type="button"
            disabled={loading}
            onClick={() => ask(sq)}
            className="px-2.5 py-1 rounded-lg border border-slate-700/80 bg-slate-950/60 hover:border-emerald-500/50 hover:text-emerald-300 text-[11px] text-slate-300 transition-colors cursor-pointer"
          >
            {sq}
          </button>
        ))}
      </div>

      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1 mb-3">
        {history.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">
            Ask any question about scores, batters, bowlers, or recent overs.
          </p>
        ) : (
          history.map((item) => (
            <div key={item.id} className="space-y-1.5 text-xs">
              <div className="rounded-xl bg-slate-800/80 px-3 py-2 text-slate-200 font-medium">
                Q: {item.question}
              </div>
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-emerald-100 leading-relaxed">
                {item.answer}
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-2 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about top scorer, run rate..."
          aria-label="Ask the Match question"
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length < 2}
          aria-label="Ask question"
          className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 transition-colors cursor-pointer"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </section>
  );
}

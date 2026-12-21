import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Target, Lock, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';

const BUCKETS = [
  { id: '0-5', label: '0–5 runs', desc: 'Quiet over' },
  { id: '6-10', label: '6–10 runs', desc: 'Balanced over' },
  { id: '11+', label: '11+ runs', desc: 'Big over' },
];

export function PredictionsPanel({ match, user, myPredictions, onPredictionCreated }) {
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (!match) return null;

  const activeInningsNum = match.currentInnings || 1;
  const activeInnings = activeInningsNum === 1 ? match.innings1 : match.innings2;
  const legalBalls = activeInnings?.legalBalls ?? 0;

  // If legalBalls is a multiple of 6 (e.g. 0, 6, 12), the upcoming over hasn't started yet!
  // Otherwise, current over is in progress (locked), so target the next over.
  const upcomingOver =
    legalBalls % 6 === 0 ? Math.floor(legalBalls / 6) + 1 : Math.floor(legalBalls / 6) + 2;

  const isMatchOver = match.status === 'completed' || upcomingOver > match.oversLimit;

  const existingForUpcoming = myPredictions.find(
    (p) => p.innings === activeInningsNum && p.over === upcomingOver
  );

  const handlePredict = async () => {
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await api.post(`/matches/${match.matchId}/predictions`, {
        innings: activeInningsNum,
        over: upcomingOver,
        bucket: selectedBucket,
      });
      onPredictionCreated?.(res.data.prediction);
      setSuccessMsg(`Locked in ${selectedBucket} for Over ${upcomingOver}!`);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not submit prediction'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Over Predictions"
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Predict Next Over</h2>
        </div>
        {!isMatchOver ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-medium">
            Innings {activeInningsNum} • Over {upcomingOver} Open
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 text-[11px]">
            <Lock className="w-3 h-3" /> Closed
          </span>
        )}
      </div>

      {!user ? (
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-center space-y-2">
          <p className="text-xs text-slate-300">
            Sign in to predict runs for Over {upcomingOver} and win leaderboard points.
          </p>
          <Link
            to="/login"
            className="inline-block px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors"
          >
            Login to Predict
          </Link>
        </div>
      ) : existingForUpcoming ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center gap-2.5 text-xs text-emerald-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            You predicted <strong>{existingForUpcoming.bucket}</strong> for Innings{' '}
            {activeInningsNum}, Over {upcomingOver}. Scoring happens when the over finishes.
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Over run buckets">
            {BUCKETS.map((b) => {
              const active = selectedBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  disabled={isMatchOver || submitting}
                  onClick={() => setSelectedBucket(b.id)}
                  className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/15 text-white'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <p className="text-xs font-bold">{b.label}</p>
                  <p className="text-[10px] text-slate-400">{b.desc}</p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isMatchOver || submitting}
            onClick={handlePredict}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors cursor-pointer"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {submitting ? 'Submitting...' : `Submit Prediction for Over ${upcomingOver}`}
          </button>
          <p className="text-[11px] text-slate-400 text-center">
            Exact match: 10 pts • Adjacent bucket: 3 pts
          </p>
        </div>
      )}

      {user && myPredictions.length > 0 && (
        <div className="pt-3 border-t border-slate-800/80">
          <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium mb-2">
            Your Predictions
          </p>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {[...myPredictions].reverse().map((p) => (
              <div
                key={`${p.innings}-${p.over}`}
                className="flex items-center justify-between text-xs rounded-lg bg-slate-950/60 border border-slate-800/70 px-3 py-1.5"
              >
                <span className="text-slate-300">
                  Inn {p.innings} • Ov {p.over}{' '}
                  <span className="text-slate-400">({p.bucket})</span>
                </span>
                {p.status === 'scored' ? (
                  <span
                    className={`font-semibold ${
                      p.points === 10
                        ? 'text-emerald-400'
                        : p.points === 3
                        ? 'text-amber-300'
                        : 'text-slate-400'
                    }`}
                  >
                    +{p.points} pts ({p.actualRuns} runs)
                  </span>
                ) : (
                  <span className="text-slate-500 text-[11px]">Pending</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

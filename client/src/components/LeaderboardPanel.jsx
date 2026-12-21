import { Trophy } from 'lucide-react';

export function LeaderboardPanel({ leaderboard, currentUserId, loading }) {
  return (
    <section
      aria-label="Prediction Leaderboard"
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
    >
      <div className="flex items-center gap-2 mb-3">
        <Trophy className="w-4 h-4 text-amber-400" />
        <h2 className="text-sm font-bold text-white">Leaderboard</h2>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 rounded-xl bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400">
          No predictions scored yet. Be the first to top the table!
        </div>
      ) : (
        <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
          {leaderboard.map((entry, idx) => {
            const isMe = currentUserId && entry.userId === currentUserId;
            return (
              <div
                key={entry.userId}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs border ${
                  isMe
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-white'
                    : 'border-slate-800/80 bg-slate-950/50 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      idx === 0
                        ? 'bg-amber-400/20 text-amber-300'
                        : idx === 1
                        ? 'bg-slate-300/20 text-slate-200'
                        : idx === 2
                        ? 'bg-orange-400/20 text-orange-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="font-medium truncate">
                    {entry.name} {isMe && <span className="text-emerald-400">(You)</span>}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-bold text-emerald-400 tabular-nums">
                    {entry.totalPoints} pts
                  </span>
                  <span className="ml-2 text-[10px] text-slate-500">
                    {entry.exactHits} exact
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

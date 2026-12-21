import { Sparkles } from 'lucide-react';
import { getBallBadge } from '../utils/cricket.js';

export function BallFeed({ balls, loading }) {
  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <div className="h-5 w-40 bg-slate-800 rounded animate-pulse" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-16 bg-slate-800/60 rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  const ordered = [...balls].sort((a, b) => b.seq - a.seq);

  return (
    <section
      aria-label="Ball-by-ball commentary"
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 flex flex-col"
    >
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-bold text-white tracking-tight">
          Ball-by-Ball Commentary
        </h2>
        <span className="text-[11px] text-slate-400">
          {balls.length} {balls.length === 1 ? 'delivery' : 'deliveries'}
        </span>
      </div>

      {ordered.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          No deliveries recorded yet. Live balls will appear here automatically.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
          {ordered.map((b) => {
            const badge = getBallBadge(b);
            return (
              <article
                key={b.seq}
                className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3 flex items-start gap-3 hover:border-slate-700 transition-colors"
              >
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {b.oversAfter}
                  </span>
                  <span
                    className={`inline-flex items-center justify-center min-w-8 h-8 px-1.5 rounded-lg border text-xs tabular-nums ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <p className="text-xs font-semibold text-slate-200">
                      {b.bowler} to {b.batter}
                    </p>
                    <div className="flex items-center gap-1.5">
                      {b.commentaryStatus === 'ready' && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-medium">
                          <Sparkles className="w-2.5 h-2.5" />
                          AI
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        #{b.seq}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {b.commentary || 'Delivery bowled.'}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

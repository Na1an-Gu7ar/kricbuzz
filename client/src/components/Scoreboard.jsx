import { Play, Pause, RotateCcw, StepForward } from 'lucide-react';
import { formatOvers, formatRunRate, getBallBadge } from '../utils/cricket.js';

export function Scoreboard({ match, recentBalls, isAdmin, onSimulate, simulatingBusy }) {
  if (!match) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 animate-pulse">
        <div className="h-5 w-48 bg-slate-800 rounded mb-4" />
        <div className="h-12 w-64 bg-slate-800 rounded mb-4" />
        <div className="h-4 w-full bg-slate-800 rounded" />
      </div>
    );
  }

  const activeInnings = match.currentInnings === 1 ? match.innings1 : match.innings2;
  const overs = formatOvers(activeInnings?.legalBalls);
  const runRate = formatRunRate(activeInnings?.runs, activeInnings?.legalBalls);
  const last12 = recentBalls.slice(-12);

  return (
    <section
      aria-label="Live Scoreboard"
      className="rounded-2xl border border-slate-800/90 bg-gradient-to-br from-slate-900 via-[#0f172a] to-slate-950 p-5 sm:p-6 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-400 text-[11px] font-bold uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping" />
            {match.status === 'completed' ? 'Final' : 'Live'}
          </span>
          <h1 className="text-sm sm:text-base font-semibold text-slate-200">
            {match.title}
          </h1>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1.5" aria-label="Admin Simulator Controls">
            <button
              type="button"
              disabled={simulatingBusy}
              onClick={() => onSimulate(match.isSimulating ? 'stop' : 'start')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              {match.isSimulating ? <Pause className="w-3.5 h-3.5 text-amber-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
              <span>{match.isSimulating ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              disabled={simulatingBusy}
              onClick={() => onSimulate('step')}
              title="Bowl 1 delivery"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <StepForward className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Step</span>
            </button>
            <button
              type="button"
              disabled={simulatingBusy}
              onClick={() => onSimulate('reset')}
              title="Reset match"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Score Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
        <div className="md:col-span-2 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center font-bold text-emerald-300 text-base">
              {match.currentInnings === 1 ? match.teamA?.shortName : match.teamB?.shortName}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                Innings {match.currentInnings} • {activeInnings?.battingTeam}
              </p>
              <div className="flex items-baseline gap-2.5">
                <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white tabular-nums">
                  {activeInnings?.runs ?? 0}/{activeInnings?.wickets ?? 0}
                </span>
                <span className="text-sm sm:text-base font-medium text-slate-400 tabular-nums">
                  ({overs} / {match.oversLimit} ov)
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 pl-0 sm:pl-4 sm:border-l border-slate-800">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Run Rate</p>
              <p className="text-lg font-bold text-emerald-400 tabular-nums">{runRate}</p>
            </div>
            {match.targetScore && (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400">Target</p>
                <p className="text-lg font-bold text-amber-300 tabular-nums">{match.targetScore}</p>
              </div>
            )}
          </div>
        </div>

        {/* Crease & Bowler */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-3.5 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-400">Striker *</span>
            <span className="font-semibold text-emerald-300">{activeInnings?.currentStriker || '—'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Non-Striker</span>
            <span className="font-medium text-slate-200">{activeInnings?.currentNonStriker || '—'}</span>
          </div>
          <div className="flex justify-between pt-1 border-t border-slate-800/80">
            <span className="text-slate-400">Bowler</span>
            <span className="font-semibold text-sky-300">{activeInnings?.currentBowler || '—'}</span>
          </div>
        </div>
      </div>

      {match.resultText && (
        <div className="mt-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2 text-xs font-semibold text-emerald-300">
          {match.resultText}
        </div>
      )}

      {/* Recent Ball Sequence */}
      <div className="mt-4 pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium mr-1">
          Recent:
        </span>
        {last12.length === 0 ? (
          <span className="text-xs text-slate-500">Waiting for first delivery...</span>
        ) : (
          last12.map((b) => {
            const badge = getBallBadge(b);
            return (
              <span
                key={b.seq}
                title={`Ov ${b.oversAfter} • ${b.batter} to ${b.bowler}`}
                className={`inline-flex items-center justify-center min-w-7 h-7 px-1.5 rounded-lg border text-xs tabular-nums ${badge.className}`}
              >
                {badge.label}
              </span>
            );
          })
        )}
      </div>
    </section>
  );
}

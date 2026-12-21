export function formatOvers(legalBalls = 0) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function formatRunRate(runs = 0, legalBalls = 0) {
  if (!legalBalls) return '0.00';
  return (runs / (legalBalls / 6)).toFixed(2);
}

export function getBallBadge(ball) {
  if (ball.isWicket) {
    return {
      label: 'W',
      className: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    };
  }
  if (ball.extraType === 'wide') {
    return {
      label: `${ball.totalRuns}wd`,
      className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  }
  if (ball.extraType === 'noball') {
    return {
      label: `${ball.totalRuns}nb`,
      className: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    };
  }
  if (ball.batRuns === 6) {
    return {
      label: '6',
      className: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50 font-bold',
    };
  }
  if (ball.batRuns === 4) {
    return {
      label: '4',
      className: 'bg-sky-500/20 text-sky-300 border-sky-400/40 font-bold',
    };
  }
  if (ball.totalRuns === 0) {
    return {
      label: '•',
      className: 'bg-slate-800 text-slate-400 border-slate-700',
    };
  }
  return {
    label: String(ball.totalRuns),
    className: 'bg-slate-800/80 text-slate-200 border-slate-700',
  };
}

export function formatTime(isoString) {
  try {
    return new Date(isoString).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

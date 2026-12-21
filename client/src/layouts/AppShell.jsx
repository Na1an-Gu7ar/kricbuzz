import { Link, useLocation } from 'react-router-dom';
import { Radio, LogOut, User, Shield, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function AppShell({ children, wsStatus }) {
  const { user, logout } = useAuth();
  const location = useLocation();

  const statusMeta = {
    connected: {
      dot: 'bg-emerald-400',
      text: 'Live Connected',
      pill: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    },
    reconnecting: {
      dot: 'bg-amber-400 animate-pulse',
      text: 'Reconnecting...',
      pill: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    },
    connecting: {
      dot: 'bg-sky-400 animate-pulse',
      text: 'Connecting...',
      pill: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    },
    disconnected: {
      dot: 'bg-rose-400',
      text: 'Disconnected',
      pill: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    },
  }[wsStatus || 'connected'];

  return (
    <div className="min-h-screen flex flex-col bg-[#090d16] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b1120]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 group-hover:bg-emerald-500/25 transition-colors">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold tracking-tight text-lg text-white">
                Krikbuzz <span className="text-emerald-400">Live</span>
              </span>
              <p className="text-[11px] text-slate-400 hidden sm:block leading-none">
                AI-Powered Match Centre
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {wsStatus && (
              <div
                aria-live="polite"
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium ${statusMeta.pill}`}
              >
                <span className={`w-2 h-2 rounded-full ${statusMeta.dot}`} />
                <span className="hidden xs:inline sm:inline">{statusMeta.text}</span>
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                  {user.role === 'admin' ? (
                    <Shield className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  <span className="font-medium text-slate-200">{user.name}</span>
                  {user.role === 'admin' && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] uppercase font-semibold">
                      Admin
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Log out"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {location.pathname !== '/login' && (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Login</span>
                  </Link>
                )}
                {location.pathname !== '/signup' && (
                  <Link
                    to="/signup"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Sign Up</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5">
        {children}
      </main>
    </div>
  );
}

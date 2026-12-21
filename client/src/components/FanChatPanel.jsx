import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, AlertCircle, Loader2 } from 'lucide-react';
import { api, getErrorMessage } from '../services/api.js';
import { formatTime } from '../utils/cricket.js';

export function FanChatPanel({ matchId, messages, user }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError('');
    setSending(true);
    try {
      await api.post(`/matches/${matchId}/chat`, { text: trimmed });
      setText('');
    } catch (err) {
      const status = err?.response?.status;
      if (status === 429) {
        setError('Slow down! Max 5 messages per 10 seconds.');
      } else if (status === 422) {
        setError(getErrorMessage(err, 'Message blocked by AI moderation.'));
      } else {
        setError(getErrorMessage(err, 'Failed to send message.'));
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Live Fan Chat"
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 flex flex-col h-[420px]"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Fan Chat</h2>
        </div>
        <span className="text-[11px] text-slate-400">AI Moderated</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 pr-1 mb-3">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500">
            No chat messages yet. Say hello!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m._id}
              className="rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="font-semibold text-emerald-300">
                  {m.userName}
                  {m.userRole === 'admin' && (
                    <span className="ml-1.5 px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] uppercase">
                      Admin
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-slate-500">{formatTime(m.createdAt)}</span>
              </div>
              <p className="text-slate-200 break-words">{m.text}</p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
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

      {user ? (
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Share your reaction..."
            aria-label="Chat message"
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Send chat message"
            className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 transition-colors cursor-pointer"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      ) : (
        <div className="text-center text-xs text-slate-400 py-1.5 border-t border-slate-800">
          <Link to="/login" className="text-emerald-400 hover:underline font-medium">
            Sign in
          </Link>{' '}
          to join the conversation.
        </div>
      )}
    </section>
  );
}

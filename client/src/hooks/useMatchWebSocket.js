import { useEffect, useRef, useState } from 'react';

function buildWsUrl(matchId, since) {
  const envWsUrl = import.meta.env.VITE_WS_URL;
  if (envWsUrl) {
    const base = envWsUrl.replace(/\/+$/, '');
    return `${base}?matchId=${encodeURIComponent(matchId)}&since=${since}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

export function useMatchWebSocket(matchId, { onBall, onCommentary, onChat, onLeaderboardUpdate }) {
  const [status, setStatus] = useState('connecting'); // 'connecting' | 'connected' | 'reconnecting' | 'disconnected'
  const lastSeqRef = useRef(0);
  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const callbacksRef = useRef({ onBall, onCommentary, onChat, onLeaderboardUpdate });

  callbacksRef.current = { onBall, onCommentary, onChat, onLeaderboardUpdate };

  useEffect(() => {
    let unmounted = false;
    let attempt = 0;

    function connect() {
      if (unmounted) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const url = buildWsUrl(matchId, lastSeqRef.current);
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) {
          ws.close();
          return;
        }
        attempt = 0;
        setStatus('connected');
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ball' && msg.ball) {
            if (msg.seq > lastSeqRef.current) {
              lastSeqRef.current = msg.seq;
            }
            callbacksRef.current.onBall?.(msg.ball, msg.match || null);
          } else if (msg.type === 'commentary') {
            callbacksRef.current.onCommentary?.(msg.seq, msg.commentary, msg.commentaryStatus);
          } else if (msg.type === 'chat' && msg.message) {
            callbacksRef.current.onChat?.(msg.message);
          } else if (msg.type === 'leaderboard_update') {
            callbacksRef.current.onLeaderboardUpdate?.(msg);
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus('reconnecting');
        attempt += 1;
        const delayMs = Math.min(5000, 800 * Math.pow(1.5, Math.min(attempt, 5)));
        reconnectTimerRef.current = setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [matchId]);

  return { status, lastSeqRef };
}

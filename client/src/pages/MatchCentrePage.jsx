import { useState, useEffect, useCallback } from 'react';
import { AppShell } from '../layouts/AppShell.jsx';
import { Scoreboard } from '../components/Scoreboard.jsx';
import { BallFeed } from '../components/BallFeed.jsx';
import { PredictionsPanel } from '../components/PredictionsPanel.jsx';
import { LeaderboardPanel } from '../components/LeaderboardPanel.jsx';
import { FanChatPanel } from '../components/FanChatPanel.jsx';
import { AskMatchPanel } from '../components/AskMatchPanel.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useMatchWebSocket } from '../hooks/useMatchWebSocket.js';
import { api } from '../services/api.js';

const MATCH_ID = 'demo';

export function MatchCentrePage() {
  const { user } = useAuth();

  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [simulatingBusy, setSimulatingBusy] = useState(false);

  const fetchLeaderboardAndPredictions = useCallback(async () => {
    try {
      const [lbRes, predRes] = await Promise.all([
        api.get(`/matches/${MATCH_ID}/leaderboard`),
        user ? api.get(`/matches/${MATCH_ID}/predictions`) : Promise.resolve({ data: { predictions: [] } }),
      ]);
      setLeaderboard(lbRes.data.leaderboard || []);
      setMyPredictions(predRes.data.predictions || []);
    } catch {
      // Non-fatal background refresh
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    setLoadingInitial(true);

    Promise.all([
      api.get(`/matches/${MATCH_ID}`),
      api.get(`/matches/${MATCH_ID}/chat`),
      api.get(`/matches/${MATCH_ID}/leaderboard`),
      user ? api.get(`/matches/${MATCH_ID}/predictions`) : Promise.resolve({ data: { predictions: [] } }),
    ])
      .then(([matchRes, chatRes, lbRes, predRes]) => {
        if (cancelled) return;
        setMatch(matchRes.data.match);
        setChatMessages(chatRes.data.messages || []);
        setLeaderboard(lbRes.data.leaderboard || []);
        setMyPredictions(predRes.data.predictions || []);
      })
      .finally(() => {
        if (!cancelled) setLoadingInitial(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleBall = useCallback((ball, matchSnapshot) => {
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      return [...prev, ball];
    });
    if (matchSnapshot) {
      setMatch(matchSnapshot);
    }
  }, []);

  const handleCommentary = useCallback((seq, commentary, commentaryStatus) => {
    setBalls((prev) =>
      prev.map((b) =>
        b.seq === seq ? { ...b, commentary, commentaryStatus } : b
      )
    );
  }, []);

  const handleChat = useCallback((message) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m._id === message._id)) return prev;
      return [...prev.slice(-99), message];
    });
  }, []);

  const { status: wsStatus } = useMatchWebSocket(MATCH_ID, {
    onBall: handleBall,
    onCommentary: handleCommentary,
    onChat: handleChat,
    onLeaderboardUpdate: fetchLeaderboardAndPredictions,
  });

  const handleSimulate = async (action) => {
    setSimulatingBusy(true);
    try {
      await api.post(`/matches/${MATCH_ID}/simulate`, { action });
      const res = await api.get(`/matches/${MATCH_ID}`);
      setMatch(res.data.match);
    } finally {
      setSimulatingBusy(false);
    }
  };

  return (
    <AppShell wsStatus={wsStatus}>
      <div className="space-y-5">
        <Scoreboard
          match={match}
          recentBalls={balls}
          isAdmin={user?.role === 'admin'}
          onSimulate={handleSimulate}
          simulatingBusy={simulatingBusy}
        />

        {/* Responsive 12-col dashboard grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left / Main column: Ball-by-Ball + Ask the Match */}
          <div className="lg:col-span-7 space-y-5">
            <BallFeed balls={balls} loading={loadingInitial && balls.length === 0} />
            <AskMatchPanel matchId={MATCH_ID} />
          </div>

          {/* Right column: Predictions + Leaderboard + Fan Chat */}
          <div className="lg:col-span-5 space-y-5">
            <PredictionsPanel
              match={match}
              user={user}
              myPredictions={myPredictions}
              onPredictionCreated={(pred) => {
                setMyPredictions((prev) => [...prev, pred]);
                fetchLeaderboardAndPredictions();
              }}
            />
            <LeaderboardPanel
              leaderboard={leaderboard}
              currentUserId={user?._id}
              loading={loadingInitial}
            />
            <FanChatPanel
              matchId={MATCH_ID}
              messages={chatMessages}
              user={user}
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}

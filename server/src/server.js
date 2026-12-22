import http from 'http';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { ensureDemoMatch } from './utils/seedDemoMatch.js';
import { ensureAdminUser } from './utils/seedAdmin.js';
import { wsManager } from './websocket/wsServer.js';
import { matchSimulator } from './simulator/matchSimulator.js';
import { scoreCompletedOver } from './services/predictionScoring.js';
import { generateAsyncCommentary } from './ai/commentaryService.js';

async function startServer() {
  await connectDB();
  await ensureDemoMatch();
  await ensureAdminUser();

  const app = createApp();
  const server = http.createServer(app);

  wsManager.attach(server);
  matchSimulator.configure({
    wsBroadcaster: wsManager,
    onOverCompleted: (matchId, innings, over) =>
      scoreCompletedOver(matchId, innings, over, wsManager),
    onBallCreated: (ball, match) =>
      generateAsyncCommentary(ball, match, wsManager),
  });

  // Start the singleton simulator exactly once for this backend instance
  await matchSimulator.start();

  server.listen(env.port, () => {
    console.log(`Krikbuzz Live server listening on port ${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

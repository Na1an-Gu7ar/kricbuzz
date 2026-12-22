# Krikbuzz Live — AI-Powered Real-Time Cricket Match Centre

Krikbuzz Live is a full-stack MERN real-time cricket match centre featuring a continuous ball-by-ball match simulator, sub-second WebSocket delivery with atomic replay-to-live handoff, over-by-over fan predictions with live leaderboard scoring, AI-moderated fan chat, and Gemini-powered commentary and match Q&A.

---

## Features

- **Continuous Live Match Engine (`demo`)**: Generates realistic cricket deliveries (dots, singles, doubles, triples, 4s, 6s, wickets, wides, no-balls) every 2.5 seconds, enforcing legal-ball over progression, strike rotation, innings transitions, and target chases.
- **Zero-Loss Real-Time WebSockets (`/ws`)**: Delivers `{ type: "ball", seq, ball }` under 1 second, supports `?since=<seq>` reconnect replay, and prevents replay/live race conditions using a per-client `REPLAYING -> LIVE` queue.
- **Over Predictions & Leaderboard**: Fans predict upcoming over run buckets (`0-5`, `6-10`, `11+`) before the over starts. Predictions lock on the first ball and score automatically when the over completes (`10` pts exact, `3` pts adjacent, `0` pts miss).
- **AI-Moderated Fan Chat**: Real-time chat over WebSockets with a 5 messages / 10 seconds sliding-window rate limiter (`429`) and Gemini moderation (`422` for abusive content).
- **Asynchronous AI Ball Commentary**: Gemini generates 1-line commentary asynchronously after ball persistence and WS broadcast so AI latency never blocks live delivery.
- **Grounded Ask the Match**: Backend calculates verified statistics from MongoDB `Ball` documents first and passes only verified JSON to Gemini, preventing hallucinations and refusing out-of-scope questions.
- **JWT Auth & Role-Based Access**: `fan` and `admin` roles with `bcryptjs` password hashing and server-side admin protection on `POST /api/matches/:id/simulate`.

---

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS v4, React Router, Axios, Lucide React, Native WebSocket API.
- **Backend**: Node.js (ES Modules), Express.js, Mongoose (MongoDB Atlas), `ws`, `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `cors`.
- **AI**: Google Gemini API (`@google/genai`).
- **Testing & Benchmarking**: Vitest, Supertest, `mongodb-memory-server`, `autocannon`.

---

## Architecture

```mermaid
flowchart LR
    Sim["Match Simulator (Singleton)"] -->|"1. Atomic $inc lastSeq + Persist"| DB[(MongoDB Atlas)]
    Sim -->|"2. Immediate Broadcast (<1s)"| WS["WebSocket Server (/ws)"]
    Sim -->|"3. Async (Non-blocking)"| AI["Gemini AI Services"]
    AI -->|"4. Update Ball + Broadcast Commentary"| WS
    WS <-->|"Replay (?since=) + Live"| Client["React + Vite Client"]
    Client <-->|"REST API (/api/*)"| Express["Express API"]
    Express <--> DB
    Express <-->|"Ask / Moderate"| AI
```

---

## Folder Structure

```text
krikbuzz-live/
├── client/
│   ├── src/
│   │   ├── components/      # Scoreboard, BallFeed, PredictionsPanel, LeaderboardPanel, FanChatPanel, AskMatchPanel
│   │   ├── context/         # AuthContext
│   │   ├── hooks/           # useMatchWebSocket (exponential backoff + since=<seq>)
│   │   ├── layouts/         # AppShell
│   │   ├── pages/           # MatchCentrePage, LoginPage, SignupPage
│   │   ├── services/        # Axios client + JWT interceptor
│   │   └── utils/           # Cricket formatting helpers
│   ├── vercel.json
│   └── package.json
├── server/
│   ├── src/
│   │   ├── ai/              # geminiClient, commentaryService, moderationService, askMatchService
│   │   ├── config/          # env, db
│   │   ├── controllers/     # auth, match, prediction, chat, ask, admin
│   │   ├── middleware/      # auth, validate, rateLimiter, errorHandler
│   │   ├── models/          # User, Match, Ball, Prediction, ChatMessage
│   │   ├── routes/          # authRoutes, matchRoutes
│   │   ├── services/        # predictionScoring, matchStats
│   │   ├── simulator/       # matchSimulator (singleton)
│   │   ├── utils/           # AppError, seedDemoMatch, seedAdmin
│   │   ├── websocket/       # wsServer (heartbeat + atomic replay-to-live)
│   │   ├── app.js           # Express app factory
│   │   └── server.js        # HTTP + WS + Simulator entry point
│   ├── scripts/             # loadTestWs.js, loadTestHttp.js
│   ├── tests/               # api.phase2, live.phase3, phase4, phase5
│   └── package.json
├── .env.example
├── render.yaml
├── README.md
└── INTERVIEW_PREPARATION.md
```

---

## Database Schema & Indexes

1. **`User`**: `name`, `email` (unique index), `passwordHash` (`select: false`), `role` (`'fan' | 'admin'`).
2. **`Match`**: `matchId` (unique index), `title`, `teamA`, `teamB`, `status`, `oversLimit`, `currentInnings`, `targetScore`, `innings1`, `innings2`, `lastSeq` (atomic DB-backed sequence counter), `isSimulating`.
3. **`Ball`**: `matchId`, `seq`, `innings`, `over`, `ball`, `batter`, `nonStriker`, `bowler`, `runs`, `batRuns`, `extras`, `extraType`, `isLegal`, `isWicket`, `wicketType`, `totalRuns`, `scoreAfter`, `wicketsAfter`, `oversAfter`, `commentary`, `commentaryStatus`.
   - Indexes: `{ matchId: 1, seq: 1 }` (unique), `{ matchId: 1, innings: 1, over: 1 }`.
4. **`Prediction`**: `matchId`, `userId`, `innings`, `over`, `bucket`, `points`, `actualRuns`, `status`.
   - Indexes: `{ matchId: 1, userId: 1, innings: 1, over: 1 }` (unique), `{ matchId: 1, status: 1, innings: 1, over: 1 }`, `{ matchId: 1, userId: 1, points: 1 }`.
5. **`ChatMessage`**: `matchId`, `userId`, `userName`, `userRole`, `text`, `createdAt`.
   - Index: `{ matchId: 1, createdAt: -1 }`.

---

## REST API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Creates `fan` user, returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticates user, returns `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Returns current authenticated user |
| `GET` | `/api/matches` | Public | Lists available matches including `demo` |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Returns `{ balls }` with `seq > since` ascending |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submits over prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Returns users ranked by prediction points |
| `GET` | `/api/matches/:id/chat` | Public | Returns recent 50 chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | Rate-limited (5/10s) & AI-moderated (`422`/`429`) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded AI Q&A returning `{ answer }` |
| `POST` | `/api/matches/:id/simulate` | Admin | Controls simulator (`start`, `stop`, `reset`, `step`) |

---

## WebSocket Protocol

Connect to `/ws?matchId=demo&since=<seq>`.

- **Ball Event**: `{ "type": "ball", "seq": 101, "ball": { ... }, "match": { ... } }`
- **Async Commentary Update**: `{ "type": "commentary", "seq": 101, "commentary": "...", "commentaryStatus": "ready" }`
- **Chat Broadcast**: `{ "type": "chat", "message": { ... } }`
- **Leaderboard Update**: `{ "type": "leaderboard_update", "matchId": "demo", "innings": 1, "over": 5, "actualRuns": 8 }`
- **Heartbeat**: Server sends WebSocket `ping` every 30s and terminates unresponsive sockets; clients may also send `{ "type": "ping" }`.

### Replay & Reconnect Mechanism (Race-Condition Safe)
When a client connects with `?since=<seq>`:
1. The server registers the client in `subscribers.get(matchId)` with `state = 'REPLAYING'` and `pendingQueue = []` **before** querying MongoDB.
2. Any live ball emitted while the DB query is in flight is pushed to `pendingQueue`.
3. When `Ball.find({ matchId, seq: { $gt: since } })` returns, the server sends all missed balls, synchronously drains `pendingQueue` discarding any `seq <= maxReplayedSeq`, and flips `state = 'LIVE'`.

---

## Prediction Scoring Algorithm

- **Buckets**: `0-5` (index 0), `6-10` (index 1), `11+` (index 2).
- **Actual Runs**: Sum of `totalRuns` (bat runs + wides/no-balls/byes/leg-byes) across all deliveries in `(matchId, innings, over)`.
- **Points**: `|predIndex - actualIndex| === 0` → **10 pts**; `1` → **3 pts**; `2` → **0 pts**.

---

## AI Integration & Guardrails

- **Commentary**: Asynchronous (`onBallCreated`); failures mark `commentaryStatus: 'fallback'` without halting the simulator.
- **Ask the Match**: `computeMatchStats()` computes all numbers deterministically in Node/MongoDB before calling Gemini. Gemini is instructed to answer strictly from that JSON and refuse unrelated questions.
- **Chat Moderation**: User text is wrapped in `<user_message>` delimiters to resist prompt injection. In production, Gemini failures return HTTP `503` (never silently bypassing moderation). In local development/test without `GEMINI_API_KEY`, a documented regex fallback is used.

---

## Local Setup

1. Copy `.env.example` to `.env` in the project root and fill in `MONGODB_URI`, `JWT_SECRET`, and `GEMINI_API_KEY`.
2. **Start Backend**:
   ```bash
   cd server
   npm install
   npm run dev
   ```
3. **Start Frontend** (in a second terminal):
   ```bash
   cd client
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173`.

---

## Testing & Load Testing

Run automated backend tests (Vitest + Supertest + `mongodb-memory-server`):
```bash
cd server
npm test
```

Run standalone 50-client WebSocket load test (against a running server on port 5000):
```bash
cd server
npm run load:ws
```

Run `autocannon` HTTP benchmark:
```bash
cd server
npm run load:http
```

---

## Deployment Instructions

1. **MongoDB Atlas**: Create a cluster, allow Render's IP / `0.0.0.0/0` (with strong DB user credentials), and copy the `MONGODB_URI`.
2. **Render (Backend)**: Deploy `server/` using `render.yaml` (`Web Service`, persistent Node process — **not** serverless, so WebSockets and the continuous simulator stay alive). Set `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, and `CLIENT_ORIGIN=https://<your-vercel-domain>`.
3. **Vercel (Frontend)**: Deploy `client/` (root directory `client`, build command `npm run build`, output directory `dist`). Set `VITE_API_URL=https://<your-render-domain>/api` and `VITE_WS_URL=wss://<your-render-domain>/ws`.

---

## Known Limitations

- The current simulator and in-memory WebSocket subscriber map assume a **single persistent backend instance**. Scaling horizontally across multiple Node instances requires a distributed leader lock (e.g. Redis `SET NX PX`) for the simulator and Redis Pub/Sub for cross-instance WebSocket broadcasting.
- Chat rate limiting is in-memory per instance; multi-instance deployments should move the sliding window to Redis.

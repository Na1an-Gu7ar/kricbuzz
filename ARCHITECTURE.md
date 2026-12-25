# Krikbuzz Live — System Architecture

## 1. System Overview

**Krikbuzz Live** is a full-stack MERN real-time cricket match centre built for the AccioJob India AI Open Challenge. It delivers ball-by-ball match updates over WebSockets, supports over-by-over fan predictions with live leaderboard scoring, provides rate-limited and AI-moderated fan chat, and includes an AI assistant ("Ask the Match") grounded in stored match statistics.

To guarantee 24/7 availability without relying on paid or rate-limited external sports feeds, the backend runs a continuous, database-backed **cricket match simulator** for match ID `demo` (`Mumbai Strikers vs Chennai Royals`). It is a simulated live match engine rather than a real-world live cricket data provider.

- **Frontend**: React 18, Vite, Tailwind CSS v4, React Router, Axios, Lucide React, Native WebSocket API (`client/`).
- **Backend**: Node.js (ES Modules), Express.js, Mongoose, `ws`, `jsonwebtoken`, `bcryptjs`, `zod`, `helmet`, `cors` (`server/`).
- **Database**: MongoDB (MongoDB Atlas in production; `mongodb-memory-server` for automated tests).
- **AI Provider**: Google Gemini API via `@google/genai` (`gemini-2.5-flash` default in `env.js`; `gemini-3-pro-preview` configured in `render.yaml`).
- **Deployment Target**: Vercel for the static React SPA (`client/vercel.json`) and Render for the persistent Node.js WebSocket/simulator service (`render.yaml`).

---

## 2. Architecture Diagram

```mermaid
flowchart LR
    Client["React + Vite Frontend (client/)"]
    REST["Express REST API (/api/*)"]
    Auth["JWT & Role Middleware"]
    WS["WebSocket Server (/ws)"]
    Sim["Match Simulator Singleton"]
    DB[("MongoDB Atlas")]
    AI["Google Gemini API (@google/genai)"]

    Client -->|"REST over HTTPS (Axios + JWT)"| REST
    REST --> Auth
    Auth --> DB
    Client <-->|"Persistent WS (/ws?matchId=demo&since=seq)"| WS
    Sim -->|"1. Atomic $inc lastSeq + Persist Ball"| DB
    Sim -->|"2. Immediate Broadcast (<1s)"| WS
    Sim -->|"3. Async Non-Blocking Commentary"| AI
    AI -->|"Update Ball + Broadcast Commentary"| WS
    REST -->|"Chat Moderation & Ask the Match"| AI
```

- **React Frontend**: Renders the live scoreboard, ball feed, prediction controls, leaderboard, fan chat, and Ask the Match UI; manages JWT state via `AuthContext` and reconnects WebSockets via `useMatchWebSocket`.
- **Express REST API**: Handles authentication, match/ball queries, prediction submissions, leaderboard aggregation, chat posting, Ask the Match queries, and admin-only simulator controls.
- **Match Simulator**: Generates deliveries every `2500ms`, enforces cricket rules (legal vs. wide/no-ball, overs, strike rotation, innings transitions), and triggers over-completion scoring.
- **WebSocket Server**: Maintains per-match subscriber sets, runs a 30s `ping`/`pong` heartbeat, replays missed balls on reconnect, and broadcasts live events.
- **MongoDB**: Persists users, matches, deliveries, predictions, and chat messages with compound unique indexes.
- **Gemini AI Services**: Generates asynchronous ball commentary, moderates fan chat, and phrases grounded answers for Ask the Match.

---

## 3. Component Responsibilities

| Component | Technology | Responsibility |
|---|---|---|
| Frontend UI | React 18, Vite, Tailwind CSS v4, React Router, Axios, Lucide React | Mobile-first match dashboard, auth screens, REST calls with JWT interceptor, live state updates |
| Backend API | Node.js, Express.js, Zod, Helmet, CORS | Input validation, centralized error mapping (`errorHandler.js`), REST endpoints (`/api/*`) |
| Database | MongoDB, Mongoose | Persistent storage, atomic `lastSeq` increment, unique indexes, leaderboard aggregation |
| Authentication | `jsonwebtoken`, `bcryptjs` | Password hashing, JWT issuance/verification, `fan` and `admin` role enforcement |
| Match Simulator | `MatchSimulator` (`matchSimulator.js`) | Continuous `2500ms` delivery generation, cricket rules, over/innings progression |
| WebSocket Server | `ws` (`MatchWebSocketManager`), Native Browser `WebSocket` | `/ws` upgrades, 30s heartbeat, `?since=<seq>` replay, atomic `REPLAYING` to `LIVE` handoff |
| Prediction System | `predictionController.js`, `predictionScoring.js` | Over-locking (`isOverLocked`), duplicate prevention, 10/3/0 scoring on over completion |
| Chat System | `chatController.js`, `rateLimiter.js` | 5 msgs / 10s sliding-window limiter (`429`), message persistence, real-time WS broadcast |
| AI Services | `@google/genai` (`geminiClient.js`, `commentaryService.js`, `moderationService.js`, `askMatchService.js`) | Non-blocking commentary, `<user_message>` chat moderation (`422`), stats-grounded Q&A |

---

## 4. Data Model

All five Mongoose models reside in `server/src/models/`. Note that `Ball`, `Prediction`, and `ChatMessage` link to `Match` via the string `matchId` (e.g., `"demo"`) rather than a Mongoose `ObjectId` ref, while `Prediction.userId` and `ChatMessage.userId` reference `User._id` via `ObjectId`.

| Model (`Collection`) | Purpose | Important Fields | Relationships & Indexes |
|---|---|---|---|
| `User` (`users`) | Registered fans and admins | `name`, `email`, `passwordHash` (`select: false`), `role` (`fan` \| `admin`), `createdAt`, `updatedAt` | `email` unique index |
| `Match` (`matches`) | Match metadata, live innings state, sequence counter | `matchId`, `title`, `teamA`, `teamB`, `status`, `oversLimit`, `currentInnings`, `targetScore`, `innings1`, `innings2`, `lastSeq`, `isSimulating` | `matchId` unique index |
| `Ball` (`balls`) | Every simulated delivery and commentary | `matchId`, `seq`, `innings`, `over`, `ball`, `batter`, `nonStriker`, `bowler`, `runs`, `batRuns`, `extras`, `extraType`, `isLegal`, `isWicket`, `wicketType`, `totalRuns`, `scoreAfter`, `wicketsAfter`, `oversAfter`, `commentary`, `commentaryStatus` | Unique `{ matchId: 1, seq: 1 }`; query `{ matchId: 1, innings: 1, over: 1 }` |
| `Prediction` (`predictions`) | Fan over-run predictions and awarded points | `matchId`, `userId`, `innings`, `over`, `bucket` (`0-5` \| `6-10` \| `11+`), `points`, `actualRuns`, `status` (`pending` \| `scored`) | `userId` refs `User`; Unique `{ matchId: 1, userId: 1, innings: 1, over: 1 }`; `{ matchId: 1, status: 1, innings: 1, over: 1 }`; `{ matchId: 1, userId: 1, points: 1 }` |
| `ChatMessage` (`chatmessages`) | Persisted fan chat messages | `matchId`, `userId`, `userName`, `userRole`, `text`, `createdAt` | `userId` refs `User`; `{ matchId: 1, createdAt: -1 }` |

```mermaid
erDiagram
    USER ||--o{ PREDICTION : "submits (userId)"
    USER ||--o{ CHAT_MESSAGE : "sends (userId)"
    MATCH ||--o{ BALL : "contains (matchId)"
    MATCH ||--o{ PREDICTION : "targets (matchId)"
    MATCH ||--o{ CHAT_MESSAGE : "hosts (matchId)"
```

---

## 5. Real-Time Data Flow

1. **Delivery Generation**: `MatchSimulator.tick()` (`matchSimulator.js`) runs every `2500ms` (guarded by `isTicking` to prevent overlap) and computes the delivery outcome, legal ball count, strike/bowler rotation, and innings/match state.
2. **Sequence & Score Update**: `Match.findOneAndUpdate({ matchId: 'demo' }, { $inc: { lastSeq: 1 }, $set: { ... } })` atomically increments `lastSeq` and updates the active innings state in a single document write.
3. **Ball Persistence**: `Ball.create(...)` persists the delivery with `seq: updatedMatch.lastSeq` and an initial deterministic fallback commentary (`commentaryStatus: 'pending'`). *(Note: The `Match` update and `Ball.create` are separate operations, not a multi-document MongoDB transaction.)*
4. **WebSocket Broadcast**: Immediately after `Ball.create()`, `wsManager.broadcastBall('demo', ballObj, updatedMatch)` pushes `{ type: 'ball', seq, ball, match }` to all connected clients.
5. **Frontend Update**: `useMatchWebSocket` updates `lastSeqRef.current` and invokes `handleBall`, which deduplicates by `seq` and updates `MatchCentrePage` state so `Scoreboard` and `BallFeed` re-render without a page reload.
6. **Post-Broadcast Processing**:
   - **Prediction Scoring**: If `overCompleted || allOut`, `scoreCompletedOver()` sums `totalRuns` (bat runs + extras) from `Ball` docs for that over, updates pending `Prediction` docs via `bulkWrite`, and emits `{ type: 'leaderboard_update' }`.
   - **AI Commentary**: `generateAsyncCommentary()` runs asynchronously without blocking `tick()`, updates `Ball` in MongoDB, and emits `{ type: 'commentary', seq, commentary, commentaryStatus: 'ready' }`.

### Sequence-Based Reconnect & Race-Condition Prevention

Clients connect to `/ws?matchId=demo&since=<seq>`. On reconnect, `useMatchWebSocket` passes its highest processed `lastSeqRef.current` using exponential backoff (`800ms` to `5000ms`). To avoid missing a ball emitted while MongoDB is being queried for missed history, `wsServer.js` registers each client in `REPLAYING` state with a `pendingQueue` **before** awaiting `Ball.find({ matchId, seq: { $gt: since } })`. Any live ball emitted during the query is buffered in `pendingQueue`. Once the query resolves, the server sends missed balls, synchronously drains `pendingQueue` discarding any `seq <= maxReplayedSeq`, and flips the client to `LIVE`.

```mermaid
sequenceDiagram
    participant Sim as MatchSimulator
    participant DB as MongoDB
    participant WS as wsServer
    participant Client as React Client

    Client->>WS: Connect /ws?matchId=demo&since=100
    WS->>WS: Register client (state=REPLAYING, pendingQueue=[])
    WS->>DB: Ball.find({ matchId: "demo", seq: { $gt: 100 } })
    Sim->>DB: $inc lastSeq (104) + Ball.create(104)
    Sim->>WS: broadcastBall(104)
    WS->>WS: Buffer 104 in client.pendingQueue
    DB-->>WS: Return balls [101, 102, 103]
    WS->>Client: Send balls 101, 102, 103
    WS->>Client: Drain pendingQueue -> Send ball 104 (seq > 103)
    WS->>WS: Set client.state = LIVE, lastSentSeq = 104
```

---

## 6. Authentication and Authorization

- **Signup (`POST /api/auth/signup`)**: Validated by Zod (`signupSchema`). Hashes password with `bcryptjs` (salt rounds `10`) and hardcodes `role: 'fan'`, ignoring any client-supplied role. Returns `{ token, user }`.
- **Login (`POST /api/auth/login`)**: Explicitly selects `+passwordHash` (otherwise hidden by `select: false`), verifies via `bcrypt.compare`, and issues a signed JWT (`{ sub: user._id, role }`, `7d` default expiry).
- **Bearer Middleware (`authenticate`)**: Extracts `Authorization: Bearer <token>`, verifies signature with `env.jwtSecret`, loads the fresh `User` from MongoDB, and attaches `req.user`.
- **Role Enforcement (`requireRole('admin')`)**: Protects `POST /api/matches/:id/simulate`. Any authenticated `fan` receives HTTP `403 FORBIDDEN`.
- **Protected Fan Endpoints**: `POST /api/matches/:id/predictions`, `GET /api/matches/:id/predictions`, and `POST /api/matches/:id/chat` all require `authenticate`; sender identity (`req.user._id`, `req.user.name`, `req.user.role`) is always taken from the server-verified user, never the request body.

---

## 7. AI Integration

All AI features use `@google/genai` via `geminiClient.js` with `AbortController` timeouts (`6s`–`8s`). When `NODE_ENV === 'test'` or `VITEST === 'true'`, `isGeminiConfigured()` returns `false` so offline tests exercise deterministic fallbacks.

- **AI Commentary (`commentaryService.js`)**: Triggered asynchronously (`onBallCreated`) after the ball is persisted and broadcast. Sends a compact JSON context (innings, over, ball, batter, bowler, runs, extras, wicket, scoreAfter, battingTeam) to Gemini for a single-sentence commentary. On error/timeout or missing key, marks `commentaryStatus: 'fallback'` without interrupting the simulator.
- **Ask the Match (`askMatchService.js` + `matchStats.js`)**: `computeMatchStats(matchId)` queries `Match` and `Ball` in MongoDB and deterministically calculates batting/bowling scorecards, run rate, top scorer, top bowler, and `lastOverSummary`. Only this verified `VERIFIED_MATCH_STATS` JSON and the question are sent to Gemini, which is instructed to refuse out-of-scope questions. In production, Gemini failure returns HTTP `503` (`AI_UNAVAILABLE`); in local dev/test without a key, a deterministic stats-backed fallback answers or refuses out-of-scope questions.
- **AI Chat Moderation (`moderationService.js`)**: Runs in `chatController.postChatMessage` after `chatRateLimiter` (`5` messages / `10s` → `429`) and before persistence/broadcast. Wraps user text in `<user_message>...</user_message>` delimiters to mitigate prompt injection and expects JSON `{"allowed": boolean, "reason": string}`. Rejects abuse with HTTP `422`. If Gemini fails (or is missing in production), fails safely with HTTP `503` rather than bypassing moderation.

---

## 8. Key Design Decisions and Trade-offs

| Design Decision | Why It Was Chosen | Advantages | Trade-offs / Limitations |
|---|---|---|---|
| **MongoDB + Mongoose** | Natural fit for nested innings subdocuments (`Match`) and event logs (`Ball`) | Fast schema iteration; atomic `$inc` for `lastSeq`; compound unique indexes prevent duplicates | Multi-document writes (`Match` + `Ball`) are not wrapped in ACID transactions; `$lookup` leaderboard aggregation is heavier than SQL joins at scale |
| **WebSockets (`ws`)** | Sub-second live ball delivery and chat updates required | Persistent full-duplex connection; 30s heartbeat cleans dead sockets; low framing overhead | Stateful connections require persistent Node hosting (Render) and cannot run on serverless functions |
| **Sequence-Based Replay (`?since=`)** | Mobile/browser disconnects must not lose or duplicate balls | Exact-order recovery via `REPLAYING` → `pendingQueue` → `LIVE` handoff | Requires persisting `lastSeq` on `Match` and storing all historical `Ball` documents for replay |
| **Built-in Match Simulator** | Continuous 24/7 `demo` match without external API keys or downtime | Deterministic testing of wides, no-balls, wickets, and 50-client latency | Not real live cricket data; simplified rules (e.g., wides/no-balls cannot cause wickets) |
| **Gemini AI (Async + Grounded)** | Rich commentary, moderation, and Q&A without stalling live feed or hallucinating | Async commentary preserves `<1s` SLA; Node-computed stats prevent math hallucinations | External API latency, rate limits, and cost; production moderation/Q&A fail closed (`503`) if Gemini is down |
| **REST + WebSocket Hybrid** | Standard CRUD/auth via REST; high-frequency push via WebSockets | Clean HTTP status codes (`401`, `403`, `409`, `422`, `429`) and Zod validation | Client must keep initial REST state (`Match`, `Chat`, `Leaderboard`) synchronized with incoming WS events |

---

## 9. Limitations and Future Improvements

### Current Limitations
- **Single-Instance In-Memory State**: `wsManager.subscribers`, `matchSimulator`, `chatRateLimiter` timestamps, and `adminController.simulationCommandInFlight` are stored in process memory, limiting deployment to a single backend instance.
- **Match Loop Stats Scope**: `matchSimulator.reset()` resets `innings1`/`innings2` on `Match` while keeping `lastSeq` monotonically increasing, but leaves prior-loop `Ball` documents in `balls`. `computeMatchStats('demo')` currently queries all `Ball` records for `demo` rather than filtering by the current match round.
- **Opening-Wide Prediction Lock Edge Case**: `isOverLocked` checks `legalBalls > (over - 1) * 6`. If the very first delivery of an over is an illegal delivery (wide/no-ball), `legalBalls` has not incremented yet, so predictions remain open until the first legal ball of that over.
- **Test & Deployment Gaps**: Backend automated tests (15 Vitest tests, including a 50-client WS test) and `vite build` pass locally, but there are no automated frontend component/E2E tests, and live Render/Vercel deployment has not yet been verified against public URLs.

### Potential Improvements
- **Redis Pub/Sub & Distributed Locks**: Use Redis Pub/Sub to fan out WebSocket events across multiple backend instances, a Redis distributed lock (`SET NX PX`) for simulator leader election, and Redis sorted sets for distributed chat rate limiting.
- **MongoDB Transactions & Round Scoping**: Wrap `Match` + `Ball` writes in a Mongoose session transaction (on Atlas replica sets) and add a `roundStartSeq` field on `Match` so `computeMatchStats` scopes strictly to the active match loop.
- **External Cricket Feed Adapter**: Abstract `MatchSimulator` behind a provider interface to plug in real-world live cricket webhooks/APIs alongside `demo`.
- **Observability & Frontend Tests**: Add structured logging, `/api/health` DB ping checks, `autocannon` CI benchmarks, and Playwright E2E tests.

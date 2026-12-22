import WebSocket from 'ws';

const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:5000/ws?matchId=demo&since=0';
const CLIENT_COUNT = Number(process.env.CLIENT_COUNT) || 50;
const DURATION_MS = Number(process.env.DURATION_MS) || 12000;

async function run() {
  console.log(`Connecting ${CLIENT_COUNT} WebSocket clients to ${WS_URL}...`);
  const clients = [];

  for (let i = 0; i < CLIENT_COUNT; i++) {
    const ws = new WebSocket(WS_URL);
    const state = { id: i, ws, seqs: [], duplicates: 0, outOfOrder: 0, latencies: [] };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'ball' && msg.ball) {
          const prev = state.seqs[state.seqs.length - 1];
          if (state.seqs.includes(msg.seq)) {
            state.duplicates += 1;
          } else if (prev !== undefined && msg.seq < prev) {
            state.outOfOrder += 1;
          }
          state.seqs.push(msg.seq);
          if (msg.ball.timestamp) {
            const lat = Date.now() - new Date(msg.ball.timestamp).getTime();
            state.latencies.push(lat);
          }
        }
      } catch {
        // ignore
      }
    });

    clients.push(state);
  }

  await Promise.all(
    clients.map(
      (c) =>
        new Promise((resolve, reject) => {
          c.ws.once('open', resolve);
          c.ws.once('error', reject);
        })
    )
  );

  console.log(`All ${CLIENT_COUNT} clients connected. Listening for ${DURATION_MS / 1000}s...`);
  await new Promise((r) => setTimeout(r, DURATION_MS));

  for (const c of clients) {
    c.ws.close();
  }

  const allSeqs = new Set(clients.flatMap((c) => c.seqs));
  const totalDuplicates = clients.reduce((s, c) => s + c.duplicates, 0);
  const totalOutOfOrder = clients.reduce((s, c) => s + c.outOfOrder, 0);
  const missedCount = clients.reduce((s, c) => s + (allSeqs.size - c.seqs.length), 0);
  const allLatencies = clients.flatMap((c) => c.latencies);
  const maxLatency = allLatencies.length ? Math.max(...allLatencies) : 0;

  console.log({
    clients: CLIENT_COUNT,
    uniqueBallsObserved: allSeqs.size,
    missedEventsAcrossClients: missedCount,
    duplicateEvents: totalDuplicates,
    outOfOrderEvents: totalOutOfOrder,
    maxObservedLatencyMs: maxLatency,
  });
}

run().catch((err) => {
  console.error('WS load test failed:', err);
  process.exit(1);
});

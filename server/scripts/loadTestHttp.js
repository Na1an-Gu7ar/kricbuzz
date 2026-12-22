import autocannon from 'autocannon';

const BASE_URL = process.env.API_BASE_URL || 'http://127.0.0.1:5000';

async function run() {
  console.log(`Running autocannon HTTP benchmark against ${BASE_URL}/api/health...`);
  const result = await autocannon({
    url: `${BASE_URL}/api/health`,
    connections: 50,
    duration: 5,
  });

  console.log({
    requestsPerSecAvg: result.requests.average,
    latencyAvgMs: result.latency.average,
    latencyP99Ms: result.latency.p99,
    errors: result.errors,
    non2xx: result.non2xx,
  });
}

run().catch((err) => {
  console.error('HTTP load test failed:', err);
  process.exit(1);
});

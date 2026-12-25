import assert from "node:assert/strict";
import { test } from "node:test";

const target = process.env.LOAD_API_URL;
const apiKey = process.env.LOAD_API_KEY;

test(
  "publishes events concurrently and reports request latency",
  { skip: !target || !apiKey ? "set LOAD_API_URL and LOAD_API_KEY for the load test" : false },
  async () => {
    const requestCount = Number(process.env.LOAD_REQUESTS ?? 200);
    const concurrency = Number(process.env.LOAD_CONCURRENCY ?? 10);
    assert.ok(Number.isInteger(requestCount) && requestCount > 0, "LOAD_REQUESTS must be a positive integer");
    assert.ok(Number.isInteger(concurrency) && concurrency > 0, "LOAD_CONCURRENCY must be a positive integer");

    const latencies: number[] = [];
    const failures: string[] = [];
    let nextRequest = 0;
    const startedAt = performance.now();
    const workers = Array.from({ length: Math.min(concurrency, requestCount) }, async () => {
      while (nextRequest < requestCount) {
        const index = nextRequest++;
        const requestStartedAt = performance.now();
        try {
          const response = await fetch(`${target}/api/v1/events`, {
            method: "POST",
            headers: {
              authorization: `Bearer ${apiKey}`,
              "content-type": "application/json",
              "idempotency-key": `load-${Date.now()}-${index}`,
            },
            body: JSON.stringify({ event_type: "load.test", payload: { sequence: index } }),
            signal: AbortSignal.timeout(30_000),
          });
          latencies.push(performance.now() - requestStartedAt);
          if (response.status !== 202) failures.push(`request ${index}: HTTP ${response.status}`);
          await response.arrayBuffer();
        } catch (error) {
          failures.push(`request ${index}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    });
    await Promise.all(workers);

    latencies.sort((a, b) => a - b);
    const elapsedSeconds = (performance.now() - startedAt) / 1000;
    const percentile = (value: number) => latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * value) - 1)] ?? 0;
    console.info(JSON.stringify({
      requests: requestCount,
      concurrency,
      elapsed_seconds: Number(elapsedSeconds.toFixed(2)),
      requests_per_second: Number((requestCount / elapsedSeconds).toFixed(2)),
      latency_ms: { p50: Number(percentile(0.5).toFixed(2)), p95: Number(percentile(0.95).toFixed(2)), max: Number((latencies.at(-1) ?? 0).toFixed(2)) },
      failures: failures.length,
    }));
    assert.deepEqual(failures, [], failures.slice(0, 10).join("\n"));
  },
);

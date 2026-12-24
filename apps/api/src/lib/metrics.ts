const requestCounts = new Map<string, number>();
const durationBuckets = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];
const durationCounts = new Map<string, number>();
let durationSum = 0;
let durationCount = 0;

// Record low-cardinality HTTP metrics without retaining request paths or user data.
export function recordHttpMetric(
  method: string,
  status: number,
  durationSeconds: number,
) {
  const labels = `method="${method}",status="${status}"`;
  requestCounts.set(labels, (requestCounts.get(labels) ?? 0) + 1);
  durationCount += 1;
  durationSum += durationSeconds;
  for (const bucket of durationBuckets) {
    if (durationSeconds <= bucket)
      durationCounts.set(
        String(bucket),
        (durationCounts.get(String(bucket)) ?? 0) + 1,
      );
  }
}

// Format the in-process HTTP counters using Prometheus text exposition format.
export function renderPrometheusMetrics() {
  const lines = [
    "# HELP hookpilot_http_requests_total Total HTTP requests handled by HookPilot.",
    "# TYPE hookpilot_http_requests_total counter",
    ...[...requestCounts].map(
      ([labels, count]) => `hookpilot_http_requests_total{${labels}} ${count}`,
    ),
    "# HELP hookpilot_http_request_duration_seconds HTTP request duration in seconds.",
    "# TYPE hookpilot_http_request_duration_seconds histogram",
    ...durationBuckets.map(
      (bucket) =>
        `hookpilot_http_request_duration_seconds_bucket{le="${bucket}"} ${durationCounts.get(String(bucket)) ?? 0}`,
    ),
    `hookpilot_http_request_duration_seconds_bucket{le="+Inf"} ${durationCount}`,
    `hookpilot_http_request_duration_seconds_sum ${durationSum}`,
    `hookpilot_http_request_duration_seconds_count ${durationCount}`,
  ];
  return `${lines.join("\n")}\n`;
}

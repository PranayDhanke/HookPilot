# HookPilot worker

The worker is a separate Go process. Run it from this directory after applying the API migrations.

Required environment:

```sh
POSTGRES_URI=postgresql://...
REDIS_URL=redis://localhost:6379/0
HMAC_SECRET=<same 64-character hex key used by the API>
```

Optional settings: `NODE_ENV` (defaults to `production`), `DELIVERY_STREAM` (`hookpilot:deliveries:v1`), `DELIVERY_DLQ_STREAM` (`hookpilot:deliveries:dlq:v1`), `DELIVERY_CONSUMER_GROUP` (`delivery-workers`), and `WORKER_ID` (defaults to `worker-1`).

The worker exposes Prometheus metrics at `http://localhost:9091/metrics` by default. Set `WORKER_METRICS_ADDR` to change the listen address. Metrics include Redis outbox publish counts and failures, delivery attempt outcomes and resulting states, and delivery attempt durations.

Run with `go run ./cmd`. The process relays PostgreSQL outbox records to Redis Streams, sends webhook POSTs, schedules due retries, and publishes final failures to the DLQ stream after five total attempts. Delivery replay from the dashboard remains an API action that creates a new delivery and outbox record.

Delivery is at least once: a worker can send the HTTP request and crash before persisting the result. Receivers should deduplicate using `X-HookPilot-Delivery-ID`. Webhook signatures use `X-HookPilot-Timestamp` and `X-HookPilot-Signature` (`v1=<hex HMAC-SHA256(timestamp + "." + raw request body)>`).

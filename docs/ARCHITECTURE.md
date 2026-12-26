# HookPilot architecture

HookPilot has a TypeScript API and dashboard backed by PostgreSQL, plus a Go worker that relays and executes webhook deliveries. Redis Streams carries queued work between the durable PostgreSQL outbox and the delivery consumer.

```mermaid
flowchart LR
    Producer[Producer application] -->|HTTPS API| API[TypeScript API]
    UI[Dashboard] -->|API requests| API
    API -->|Event, delivery, and outbox in one transaction| DB[(PostgreSQL)]
    DB --> Relay[Go outbox relay]
    Relay -->|XADD| Redis[(Redis Streams)]
    Redis -->|Consumer group| Delivery[Go delivery worker]
    Delivery -->|Signed HTTP POST| Destination[Webhook destination]
    Delivery -->|Attempt and state| DB
    Scheduler[Go retry scheduler] -->|Due retry and expired lease recovery| DB
    Prometheus[Prometheus] -->|/metrics| API
    Prometheus -->|/metrics| Delivery
    Grafana[Grafana] --> Prometheus
```

## Event acceptance and durable work

The API validates the event and writes its event record, matching delivery records, and outbox rows in the same PostgreSQL transaction. Destination test and user-requested replay operations also create outbox records. This means accepted work remains durable if Redis or the worker is unavailable at that moment.

The outbox relay claims unpublished rows in small batches using PostgreSQL row locks with `SKIP LOCKED`, then publishes them to the configured Redis delivery stream. Dead-letter outbox records are sent to the separate DLQ stream. A successful Redis write is followed by marking the row published in PostgreSQL. The relay may publish a record more than once if it stops between those two operations.

## Delivery and recovery

The worker reads entries through a Redis consumer group, claims the matching delivery in PostgreSQL, and sends a signed HTTP POST. The delivery record has a processing lease. If a worker exits during an attempt, the retry scheduler can reset an expired lease and create a fresh outbox row. Temporary HTTP failures are scheduled for retry with backoff; exhausted or permanent failures become permanently failed and create a dead-letter outbox record.

Delivery is at least once. A receiver should deduplicate using `X-HookPilot-Delivery-ID`. The signing headers are `X-HookPilot-Timestamp` and `X-HookPilot-Signature`, where the signature is HMAC-SHA256 over `timestamp + "." + raw request body`.

## Observability

The API exposes Prometheus text metrics at `/metrics`. The Go worker exposes its own `/metrics` endpoint, on port 9091 by default, with counters for outbox publishing and delivery outcomes plus a delivery attempt duration histogram. The deployment Prometheus config scrapes both services. Grafana is provisioned with the HookPilot dashboard.

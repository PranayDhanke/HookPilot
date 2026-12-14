# HookPilot System Architecture — v1

## 1. Purpose

HookPilot is a multi-tenant webhook delivery platform. It accepts business events from producer applications and delivers them to subscribed receiver endpoints with durable tracking, retries, signatures, and replay.

## 2. High-level architecture

```mermaid
flowchart LR
    P[Producer Application] -->|HTTPS POST /events| API[Node.js API]
    UI[Next.js Dashboard] -->|HTTPS REST| API

    API -->|Transaction: event + deliveries + outbox| DB[(PostgreSQL)]
    DB -->|Unpublished outbox rows| RELAY[Outbox Relay]
    RELAY -->|XADD delivery job| STREAM[(Redis Streams)]

    STREAM -->|Consumer group| WORKER[Go Delivery Workers]
    WORKER -->|Read event and destination| DB
    WORKER -->|Signed HTTP POST| R1[Receiver: Inventory]
    WORKER -->|Signed HTTP POST| R2[Receiver: Notifications]

    WORKER -->|Persist attempt/result| DB
    WORKER -->|Schedule retry| ZSET[(Redis Sorted Set)]
    SCHED[Retry Scheduler] -->|Read due retries| ZSET
    SCHED -->|Re-enqueue job| STREAM

    PROM[Prometheus] -. scrape .-> API
    PROM -. scrape .-> WORKER
    PROM -. scrape .-> REDIS[Redis Exporter]
    GRAF[Grafana] --> PROM
```

## 3. Component responsibilities

### Next.js dashboard
- Workspace and environment selection.
- Destination and subscription management.
- Event and delivery exploration.
- Attempt history and failure details.
- Manual replay.
- API key management.
- Help and developer documentation.

### Node.js + Express API
- Dashboard and producer-facing REST endpoints.
- API key authentication and user session authorization.
- Workspace/environment scoping.
- Request validation, rate limiting, and payload limits.
- Producer idempotency.
- Destination and subscription management.
- Event fan-out into per-destination delivery records.
- Replay requests and audit records.
- Health endpoints and API metrics.

### PostgreSQL
Durable source of truth for:
- Workspaces, memberships, and environments.
- API key metadata.
- Destinations and subscriptions.
- Events and payloads.
- Deliveries and attempts.
- Idempotency records.
- Outbox records.
- Replay audit records.

### Transactional outbox relay
The API does not directly rely on Redis as the only record of accepted work.

The API inserts event, delivery, and outbox rows in one PostgreSQL transaction. The relay publishes outbox rows to Redis Streams. If Redis is unavailable, the outbox remains in PostgreSQL and can be published later.

A crash after Redis publish but before the outbox row is marked published can create a duplicate stream message. Workers therefore need idempotent state checks; the outbox pattern prevents lost publication, not all duplicate messages.

### Redis Streams
- Carries delivery jobs.
- Uses consumer groups for multiple workers.
- Tracks pending messages.
- Supports acknowledgement after durable result recording.
- Supports pending-message claiming/recovery after worker failure.

Suggested stream: `hookpilot:delivery-jobs`.

Suggested consumer group: `delivery-workers`.

A stream message should contain identifiers and routing metadata, not be treated as the canonical event payload. Workers load authoritative event/destination data from PostgreSQL.

### Go delivery workers
- Consume delivery jobs.
- Verify delivery is still eligible.
- Load event and destination configuration.
- Sign requests using HMAC.
- Enforce HTTP timeout, bounded concurrency, and response size limits.
- Record each attempt.
- Classify response outcomes.
- Schedule retryable failures.
- Acknowledge stream messages after result persistence.

### Retry scheduler
- PostgreSQL stores the authoritative `next_attempt_at` and delivery state.
- Redis sorted set indexes scheduled retry IDs by due timestamp.
- Scheduler selects due items and re-enqueues them to Redis Streams.
- Scheduler and worker operations must tolerate duplicate scheduling and publication.
- Rebuild the Redis schedule from PostgreSQL if Redis data is lost.

Suggested sorted set: `hookpilot:scheduled-retries`.

### Receiver application
The receiver:
- Validates the HMAC signature and timestamp.
- Uses `X-HookPilot-Event-ID` as a deduplication key.
- Atomically records the event ID with its business operation.
- Returns a 2xx response after durable acceptance/processing.

## 4. Event lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant P as Producer
    participant A as HookPilot API
    participant D as PostgreSQL
    participant O as Outbox Relay
    participant R as Redis Streams
    participant W as Go Worker
    participant C as Receiver

    P->>A: POST /events + API key + Idempotency-Key
    A->>D: Begin transaction
    A->>D: Check/claim idempotency key
    A->>D: Insert event, deliveries, outbox rows
    A->>D: Commit
    A-->>P: 202 Accepted + event_id

    O->>D: Read unpublished outbox rows
    O->>R: Publish delivery job
    O->>D: Mark outbox published

    W->>R: Read group message
    W->>D: Load event and destination
    W->>C: Signed HTTP POST + stable event ID
    C->>C: Verify signature and deduplicate
    C-->>W: HTTP response
    W->>D: Persist attempt and delivery state
    W->>R: ACK message
```

## 5. Producer idempotency vs receiver idempotency

These solve different duplicate problems.

### Producer-to-HookPilot
- Producer sends `Idempotency-Key`.
- HookPilot scopes it to an environment.
- Same key + same request hash returns the original event result.
- Same key + different request hash returns `409`.
- This prevents repeated producer HTTP requests from creating duplicate HookPilot events.

### HookPilot-to-receiver
- HookPilot creates a stable event ID.
- Every retry and replay carries that same event ID.
- Receiver stores processed IDs with a unique constraint.
- Receiver atomically commits the business operation and processed ID.

This protects receiver business logic when a previous request succeeded but its response was lost. It does not stop HookPilot from making another HTTP request.

## 6. Failure and recovery cases

### Redis unavailable during ingestion
- PostgreSQL transaction still persists event, delivery, and outbox rows.
- API can accept the event after DB commit.
- Relay keeps retrying unpublished outbox records.
- Alert on outbox backlog.

### Worker crashes after reading a message
- Message remains pending in the consumer group.
- Recovery process claims stale pending messages.
- Worker checks PostgreSQL state before making a request.
- Duplicate execution remains possible and must be safe.

### Receiver processes event but response is lost
- Worker records timeout if it can persist the timeout.
- Retry is scheduled.
- Same event ID is sent again.
- Receiver recognizes the duplicate and returns 2xx without repeating the business operation.
- HookPilot records the later successful acknowledgement.

### Worker crashes after receiver success but before recording result
- Stream message remains pending or is reclaimed.
- HookPilot may send the request again.
- Receiver-side idempotency prevents repeating the business effect.
- HookPilot cannot infer the earlier success because it never received/persisted the response.

### Retry limit reached
- Delivery transitions to `permanently_failed`.
- Attempt history remains available.
- Dashboard can request manual replay.
- Replay creates a new delivery record linked to the original and uses the same event ID.

## 7. Delivery semantics

- Delivery is at-least-once.
- Duplicate HTTP requests are possible.
- Exactly-once network delivery is not promised.
- Receiver idempotency can provide effectively-once business effects when correctly implemented.
- HTTP 2xx means the receiver acknowledged the request; it is not independent proof of downstream business completion.

## 8. Security requirements

- Hash API key secrets; display once.
- Encrypt destination signing secrets at rest or use a secrets manager.
- Verify HMAC signatures using raw request bytes and constant-time comparison.
- Enforce timestamp tolerance.
- Apply tenant/environment authorization on every operation.
- Protect outbound HTTP from SSRF, private IPs, metadata services, DNS rebinding, and unsafe redirects.
- Bound payload size, response size, request duration, retries, and worker concurrency.
- Redact credentials and sensitive payload fields from logs.
- Rate limit producer API and dashboard actions.
- Audit destructive operations and manual replay.

## 9. Observability

Expose metrics such as:
- `hookpilot_events_accepted_total`
- `hookpilot_deliveries_total{status=...}`
- `hookpilot_delivery_attempts_total{outcome=...}`
- `hookpilot_delivery_duration_seconds`
- `hookpilot_queue_pending_messages`
- `hookpilot_outbox_unpublished`
- `hookpilot_retries_scheduled_total`
- `hookpilot_worker_active`
- `hookpilot_destination_response_codes_total`

Use Prometheus to scrape API/worker/exporter metrics and Grafana to visualize:
- Delivery success rate.
- Failure rate.
- Queue backlog.
- Retry backlog.
- P50/P95/P99 delivery latency.
- Worker utilization.
- Outbox age and backlog.

Do not use high-cardinality labels such as event IDs, delivery IDs, customer IDs, or full URLs in Prometheus metrics.

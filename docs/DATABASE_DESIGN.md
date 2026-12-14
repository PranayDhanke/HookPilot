# HookPilot Database Design — PostgreSQL v1

## 1. Design goals

The database is the durable source of truth for HookPilot. Redis is used for messaging and scheduling, not as the only copy of event or delivery state.

The model separates:
- Workspace/tenant ownership.
- API credentials.
- Destinations and subscriptions.
- Events.
- Per-destination deliveries.
- Individual HTTP attempts.
- Producer idempotency records.
- Transactional outbox records.
- Replay/audit history.

All tenant-owned rows must be scoped to a workspace and environment. Every query must enforce that scope.

## 2. Entity relationship overview

```mermaid
erDiagram
    USERS ||--o{ WORKSPACE_MEMBERS : belongs_to
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : has
    WORKSPACES ||--o{ ENVIRONMENTS : contains
    ENVIRONMENTS ||--o{ API_KEYS : owns
    ENVIRONMENTS ||--o{ DESTINATIONS : owns
    DESTINATIONS ||--o{ DESTINATION_SUBSCRIPTIONS : has
    ENVIRONMENTS ||--o{ EVENTS : receives
    EVENTS ||--o{ DELIVERIES : fans_out_to
    DESTINATIONS ||--o{ DELIVERIES : receives
    DELIVERIES ||--o{ DELIVERY_ATTEMPTS : records
    ENVIRONMENTS ||--o{ IDEMPOTENCY_KEYS : scopes
    EVENTS ||--o{ OUTBOX_EVENTS : publishes
    DELIVERIES ||--o{ OUTBOX_EVENTS : schedules
    DELIVERIES ||--o{ DELIVERY_REPLAYS : replayed_as
```

## 3. Tables

### users
Identity-provider user reference and basic profile data. If an external auth provider owns user identity, store its stable subject ID rather than passwords.

Key fields:
- `id` UUID primary key
- `auth_subject` unique provider subject
- `email`
- `display_name`
- `created_at`, `updated_at`

### workspaces
A tenant boundary.

Key fields:
- `id`
- `name`
- `slug`
- `created_at`, `updated_at`

### workspace_members
Membership and role mapping.

Key fields:
- `workspace_id`
- `user_id`
- `role` (`owner`, `admin`, `developer`, `viewer`)
- `created_at`

Unique constraint: `(workspace_id, user_id)`.

### environments
Separate development and production resources.

Key fields:
- `id`
- `workspace_id`
- `name` (`development` or `production`)
- `created_at`

Unique constraint: `(workspace_id, name)`.

### api_keys
API key metadata and hash.

Key fields:
- `id`
- `environment_id`
- `name`
- `prefix`
- `secret_hash`
- `last_used_at`
- `revoked_at`
- `created_at`

Never store the plaintext API secret.

### destinations
Receiver endpoint configuration.

Key fields:
- `id`
- `environment_id`
- `name`
- `url`
- `description`
- `status` (`active`, `disabled`, `deleted`)
- `signing_secret_ciphertext` or reference to a secret manager
- `created_at`, `updated_at`, `deleted_at`

Signing secrets must be encrypted at rest or held in a secrets manager. They cannot be recovered from a one-way hash because workers need the secret to calculate HMAC signatures.

### destination_subscriptions
Many-to-many mapping between destinations and event types.

Key fields:
- `destination_id`
- `event_type`
- `created_at`

Unique constraint: `(destination_id, event_type)`.

For v1, an `event_type` string is sufficient. Add a separate event type registry only when event schemas, descriptions, or versioning are required.

### events
The canonical accepted event.

Key fields:
- `id`
- `environment_id`
- `event_type`
- `payload` JSONB
- `source`
- `occurred_at`
- `created_at`

The HookPilot event ID is stable and is used on every delivery retry and replay.

### idempotency_keys
Deduplicates producer publish requests.

Key fields:
- `id`
- `environment_id`
- `idempotency_key`
- `request_hash`
- `event_id`
- `response_status`
- `response_body` JSONB
- `created_at`
- `expires_at`

Unique constraint: `(environment_id, idempotency_key)`.

The request hash detects accidental reuse of the same key with a different request body. Store enough response metadata to return the original result for duplicate requests.

### deliveries
One logical delivery to one destination.

Key fields:
- `id`
- `environment_id`
- `event_id`
- `destination_id`
- `status`
- `attempt_count`
- `next_attempt_at`
- `last_attempt_at`
- `delivered_at`
- `last_error_code`
- `last_error_message`
- `replay_of_delivery_id` nullable
- `created_at`, `updated_at`

An event can have multiple delivery rows, one for each matching destination. A failure at one destination must not block another destination.

### delivery_attempts
Immutable record of each outbound HTTP attempt.

Key fields:
- `id`
- `delivery_id`
- `attempt_number`
- `started_at`
- `completed_at`
- `http_status_code`
- `duration_ms`
- `outcome`
- `error_code`
- `error_message`
- `response_excerpt` (bounded and sanitized)

Unique constraint: `(delivery_id, attempt_number)`.

Avoid storing unlimited response bodies. Apply size limits, redact secrets/PII, and define retention.

### outbox_events
Transactional outbox records.

Key fields:
- `id`
- `environment_id`
- `event_id`
- `delivery_id`
- `message_type`
- `payload` JSONB
- `published_at`
- `created_at`
- `locked_until`
- `publish_attempts`

The outbox row is inserted in the same transaction as the event and delivery rows. The relay publishes it to Redis Streams and then marks it published. The relay must tolerate a crash after publishing but before marking the row published; duplicate queue messages are possible and must be safe.

### delivery_replays
Audit information for manual replay requests.

Key fields:
- `id`
- `original_delivery_id`
- `new_delivery_id`
- `requested_by_user_id`
- `reason`
- `created_at`

A replay should create a new delivery record linked to the original, preserving historical attempts. It should reuse the same event ID, so receiver-side idempotency still works.

## 4. Transaction boundaries

### Publish event transaction

Within one PostgreSQL transaction:
1. Claim/insert the idempotency key (if supplied).
2. If duplicate key exists, compare request hash and return the existing result after transaction handling.
3. Insert the event.
4. Resolve active matching destinations using the same environment.
5. Insert one delivery per matching destination.
6. Insert one outbox row per delivery.
7. Associate idempotency record with the event and store response metadata.
8. Commit.

Only return `202 Accepted` after the transaction commits.

Important concurrency detail: concurrent requests with the same idempotency key must be serialized by the unique constraint. On conflict, load the existing record and compare request hashes. Do not rely on an application-level "check then insert" without a database uniqueness constraint.

### Worker attempt transaction

Do not hold a DB transaction open during the HTTP request.

1. Worker claims a stream message.
2. Load event and destination.
3. Create/mark attempt as started and update delivery state.
4. Commit.
5. Perform HTTP request.
6. In a new transaction, finalize the attempt and update delivery status/next attempt.
7. Acknowledge the stream message only after the result is durably recorded.

If the worker crashes after the receiver processes the request but before HookPilot records the response, the message may be delivered again. Stable event ID and receiver idempotency protect the receiver's business operation.

### Retry scheduling

1. On retryable failure, persist `retry_scheduled` and `next_attempt_at` in PostgreSQL.
2. Add a retry schedule entry to Redis sorted set.
3. The scheduler reads due entries and publishes a new stream job.
4. Make scheduler publication idempotent or tolerate duplicate queue entries.
5. Worker must verify the delivery is still eligible before executing it.

PostgreSQL remains the source of truth. Redis sorted set is a scheduling index that can be rebuilt from due rows if lost.

## 5. Indexing recommendations

At minimum:
- `events(environment_id, created_at DESC, id)`
- `events(environment_id, event_type, created_at DESC)`
- `deliveries(environment_id, status, created_at DESC)`
- `deliveries(event_id)`
- `deliveries(destination_id, created_at DESC)`
- `deliveries(status, next_attempt_at)` for due retries
- `delivery_attempts(delivery_id, attempt_number DESC)`
- `outbox_events(published_at, created_at)` for unpublished rows
- unique `idempotency_keys(environment_id, idempotency_key)`
- unique `destination_subscriptions(destination_id, event_type)`

Use partial indexes for active/unpublished/due rows where appropriate.

## 6. Data lifecycle and retention

Define retention policies before production:
- Events and delivery metadata: configurable by plan/environment.
- Attempt response excerpts: short retention and strict size limits.
- Expired idempotency records: cleanup after the documented idempotency window.
- Outbox records: retain briefly after publication for debugging, then archive/delete according to policy.
- Audit records: retain according to security requirements.

Do not delete an event while active deliveries still reference it.

## 7. Multi-tenant isolation

- Every tenant-owned query must include `environment_id` or derive it through a tenant-scoped parent.
- Use foreign keys and composite constraints where useful to prevent cross-environment references.
- Never trust tenant/environment IDs supplied in request JSON.
- Add PostgreSQL Row-Level Security only if its operational model is understood and consistently applied; application-level scoping is mandatory regardless.
- Test that one workspace cannot read, update, replay, or delete another workspace's resources.

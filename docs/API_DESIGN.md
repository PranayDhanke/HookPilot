# HookPilot API Design — v1

## 1. API conventions

- Base path: `/api/v1`
- Transport: HTTPS in deployed environments.
- Content type: `application/json`
- Timestamps: RFC 3339 UTC, e.g. `2026-12-14T06:30:00Z`.
- IDs: opaque prefixed identifiers such as `evt_...`, `dst_...`, `del_...`, `att_...`, `key_...`.
- Pagination: cursor-based using `limit` and `starting_after`.
- Environment: resources belong to a workspace and an environment (`development` or `production`).
- Tenant scope is derived from the authenticated API key/session, never trusted from a caller-supplied `tenant_id`.

Example response envelope:

```json
{
  "data": {},
  "request_id": "req_01J..."
}
```

List response:

```json
{
  "data": [],
  "has_more": false,
  "next_cursor": null,
  "request_id": "req_01J..."
}
```

## 2. Authentication

### Server-to-server API

Producer applications use a workspace API key:

```http
Authorization: Bearer hp_live_xxxxxxxxx
```

Use distinct development and production keys. Store only a cryptographic hash of the secret; display the full secret once at creation. The visible prefix can help identify a key without revealing it.

### Dashboard authentication

Use a session-based authentication provider or secure server-managed session. Do not store passwords or long-lived bearer tokens in browser local storage. Enforce workspace membership and role checks on every protected operation.

Suggested roles:
- `owner`: full workspace control, including deletion and key management.
- `admin`: manage destinations, keys, and operational resources.
- `developer`: publish events and inspect resources.
- `viewer`: read-only access.

## 3. Core resources and endpoints

### Workspaces and environments

Dashboard/session endpoints:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/workspaces` | List workspaces for signed-in user |
| POST | `/workspaces` | Create workspace |
| GET | `/workspaces/{workspace_id}` | Read workspace |
| PATCH | `/workspaces/{workspace_id}` | Update workspace |
| GET | `/environments` | List environments in active workspace |

The active workspace is selected through the authenticated session/context. Do not accept arbitrary workspace IDs without verifying membership.

### API keys

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api-keys` | List key metadata |
| POST | `/api-keys` | Create key; return secret once |
| POST | `/api-keys/{key_id}/revoke` | Revoke key |

API key management requires an authenticated owner or admin. The key is created
for the active environment from the authenticated Redis account context, so the
request does not include an environment name or ID.

Create request:

```json
{
  "name": "ShopNow integration"
}
```

Response (secret shown only once):

```json
{
  "data": {
    "id": "key_123",
    "name": "ShopNow development",
    "prefix": "hp_test_ab12...",
    "secret": "hp_test_ab12...",
    "environment": "development",
    "createdAt": "2026-12-14T06:30:00Z"
  }
}
```

Never return the stored hash or full secret from `GET /api-keys`.

### Destinations

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/destinations` | List destinations |
| POST | `/destinations` | Register destination |
| GET | `/destinations/{destination_id}` | Destination details |
| PATCH | `/destinations/{destination_id}` | Update name, URL, state |
| DELETE | `/destinations/{destination_id}` | Soft-delete/disable destination |
| POST | `/destinations/{destination_id}/test` | Send a test webhook |

Create request:

```json
{
  "name": "Inventory service",
  "url": "https://inventory.example.com/hooks/hookpilot",
  "description": "Receives order events",
  "event_types": ["order.created", "order.cancelled"]
}
```

The API accepts `event_types` on create and replaces the destination's
subscriptions with that list. Subscription changes can also be read or replaced
through the dedicated subscription endpoints below.

Response:

```json
{
  "data": {
    "id": "dst_123",
    "name": "Inventory service",
    "url": "https://inventory.example.com/hooks/hookpilot",
    "status": "active",
    "event_types": ["order.created", "order.cancelled"],
    "created_at": "2026-12-14T06:30:00Z"
  }
}
```

Security requirements:
- Require HTTPS outside explicitly configured local development.
- Validate and resolve DNS safely; block loopback, private, link-local, multicast, and cloud metadata addresses.
- Revalidate DNS at connection time or use a controlled egress layer to reduce DNS-rebinding/SSRF risk.
- Restrict redirects or validate every redirect target.
- Never allow a destination URL to access internal infrastructure.

### Event types and subscriptions

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/event-types` | List event types used in workspace |
| PUT | `/destinations/{destination_id}/subscriptions` | Replace destination subscriptions |
| GET | `/destinations/{destination_id}/subscriptions` | Read subscriptions |

`GET /event-types` lists the sorted event types observed or subscribed to in the
active environment. New event types are created by publishing an event or
subscribing a destination; there is no separate registry.

Subscription request:

```json
{
  "event_types": ["order.created", "payment.completed"]
}
```

For v1, event types can be free-form validated strings with a documented naming convention. Do not build a separate event-type registry unless the product needs metadata or schema management.

### Publish an event

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/events` | Accept and route a new event |
| GET | `/events` | List events |
| GET | `/events/{event_id}` | Event details and associated deliveries |

Request:

```http
POST /api/v1/events
Authorization: Bearer hp_test_xxxxxxxxx
Idempotency-Key: shopnow-order-1001
Content-Type: application/json
```

```json
{
  "event_type": "order.created",
  "payload": {
    "order_id": "order-1001",
    "amount": 1499,
    "currency": "INR"
  },
  "occurred_at": "2026-12-14T06:25:00Z"
}
```

Accepted response:

```json
{
  "data": {
    "event_id": "evt_123",
    "status": "accepted",
    "deliveries_created": 2,
    "duplicate": false,
    "created_at": "2026-12-14T06:30:00Z"
  },
  "request_id": "req_123"
}
```

Use HTTP `202 Accepted` because delivery is asynchronous. The event ID is generated by HookPilot and remains stable across all delivery attempts.

#### Producer idempotency rules

- `Idempotency-Key` is supplied by the producer. HookPilot does not require the producer to use HookPilot's event ID as this key.
- Scope uniqueness by `(environment_id, idempotency_key)`.
- Store a canonical request hash and the original response metadata.
- Same key + same request hash: return the original event result; do not create another event or delivery set.
- Same key + different request hash: return `409 idempotency_key_reused`.
- Define a documented retention window. Keep the key record at least as long as the supported producer retry window.
- If no key is supplied, the request is treated as a new publish operation. Consider requiring the key for production environments.

HookPilot currently retains idempotency records for 24 hours.

### Deliveries

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/deliveries` | List deliveries |
| GET | `/deliveries/{delivery_id}` | Delivery details and attempt history |
| POST | `/deliveries/{delivery_id}/replay` | Create a manual replay |
| GET | `/deliveries/{delivery_id}/attempts` | List attempts |

Replay request:

```json
{
  "reason": "Receiver deployment fixed"
}
```

Replay response:

```json
{
  "data": {
    "delivery_id": "del_123",
    "replay_delivery_id": "del_456",
    "status": "queued"
  }
}
```

Recommended semantics: replay creates a **new delivery record** linked to the original delivery and reuses the same event ID and payload. It must not erase or rewrite the original attempt history. Apply authorization, rate limits, and a replay audit record.

### Operational endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health/live` | Process liveness |
| GET | `/health/ready` | Readiness including required dependencies |
| GET | `/metrics` | Prometheus metrics; restrict access |

## 4. Delivery request contract

Every outbound webhook should include:

```http
Content-Type: application/json
X-HookPilot-Event-ID: evt_123
X-HookPilot-Delivery-ID: del_123
X-HookPilot-Event-Type: order.created
X-HookPilot-Timestamp: 1797229800
X-HookPilot-Signature: v1=<hex-hmac>
```

Signature recommendation:

```text
signed_payload = timestamp + "." + raw_request_body
signature = HMAC-SHA256(destination_secret, signed_payload)
```

The receiver should:
1. Read the raw request body.
2. Verify the signature using constant-time comparison.
3. Enforce a timestamp tolerance to reduce replay attacks.
4. Check `X-HookPilot-Event-ID` in its processed-event store.
5. If already processed, return a 2xx response without repeating the business operation.
6. Otherwise, atomically perform its business operation and insert the processed event ID in the same transaction.
7. Return a 2xx response after durable processing.

A valid signature proves the request was signed by a party holding the secret; it does not prove the receiver's business operation succeeded.

## 5. Status model

Event status is an aggregate/summary and should not replace per-destination delivery state.

Delivery statuses:
- `queued`
- `processing`
- `retry_scheduled`
- `delivered`
- `permanently_failed`
- `cancelled`

Attempt outcomes:
- `succeeded`
- `http_error`
- `timeout`
- `connection_error`
- `invalid_response`

Suggested retry policy:
- Retry network errors and timeouts.
- Retry `408`, `429`, and `5xx`.
- Treat most other `4xx` responses as permanent failures, subject to explicit policy.
- Respect a valid `Retry-After` header, bounded by configured limits.
- Use exponential backoff with jitter and a maximum delay.
- Make maximum attempts and retry policy configurable per environment or destination.

## 6. Error format

```json
{
  "error": {
    "code": "idempotency_key_reused",
    "message": "This idempotency key was already used with a different request.",
    "details": {},
    "request_id": "req_123"
  }
}
```

Recommended HTTP codes:
- `400` malformed request
- `401` missing/invalid credentials
- `403` authenticated but not permitted
- `404` resource not found in caller's tenant
- `409` idempotency conflict or state conflict
- `413` payload too large
- `422` semantic validation failure
- `429` rate limit exceeded
- `500` unexpected internal error
- `503` temporarily unavailable

Never expose another tenant's resource existence through error differences.

## 7. Filtering and pagination

Common query parameters:
- `limit` (default 25, max 100)
- `starting_after`
- `status`
- `event_type`
- `destination_id`
- `created_after`
- `created_before`

Use stable cursor pagination ordered by `(created_at, id)`. Validate filters and ensure all queries include tenant/environment scope.

## 8. API implementation notes

- Validate all input at the API boundary.
- Set request IDs and structured logs.
- Enforce request body size limits and rate limits.
- Store secrets as hashes or encrypted values as appropriate.
- Never log API keys, signing secrets, or sensitive payload fields.
- Use a consistent error middleware.
- Use database transactions for event and delivery record creation.
- Do not hold a database transaction open while making outbound HTTP requests.

All successful API responses include `success` and `data` fields. Errors use an
`error` object with `code`, `message`, and `request_id`; `x-request-id` is also
returned as a response header. A publish or test request creates deliveries and
delivery records transactionally. This API does not execute delivery; queued records require a separate delivery system.

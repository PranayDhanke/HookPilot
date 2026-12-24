# HookPilot API Architecture

HookPilot currently runs as a Node.js API. It manages workspaces, destinations, subscriptions, event acceptance, and delivery metadata. It does not execute webhook delivery.

```mermaid
flowchart LR
    P[Producer Application] -->|HTTPS API| API[Node.js API]
    UI[Dashboard] -->|HTTPS REST| API
    API --> DB[(PostgreSQL)]
```

The API stores accepted events, creates queued delivery records, and inserts matching outbox rows in the same PostgreSQL transaction. Destination test and replay endpoints also write outbox rows. This keeps accepted work durable if a downstream Go relay or worker is unavailable. The Node.js API does not poll or publish outbox rows, make outbound webhook requests, sign requests for receivers, or schedule retries.

The API exposes delivery and attempt history endpoints for persisted records. A separate Go service can publish pending outbox rows and execute delivery; delivery execution, retry scheduling, and attempt updates are outside this API service.

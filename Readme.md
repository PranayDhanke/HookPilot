# HookPilot

<p align="center">
  <!-- ADD YOUR LOGO HERE: docs/assets/hookpilot-logo.png -->
  <img src="./docs/images/readmeLogo.png" alt="HookPilot Logo" width="140" />
</p>

<h3 align="center">Reliable Webhook Delivery Infrastructure</h3>

<p align="center">
  A distributed webhook delivery engine built for reliability, observability, and fault recovery.
</p>

<p align="center">
  <!-- Replace these placeholder badge URLs when the repository is public -->
  <a href="#"><img src="https://img.shields.io/badge/status-under%20development-orange" alt="Project Status" /></a>
  <a href="#"><img src="https://img.shields.io/badge/Go-00ADD8?logo=go&logoColor=white" alt="Go" /></a>
  <a href="#"><img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="#"><img src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" /></a>
  <a href="#"><img src="https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white" alt="Redis" /></a>
</p>

<p align="center">
  <a href="#overview">Overview</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#features">Features</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#documents">Documents</a>
</p>

---

<!-- ADD YOUR HERO IMAGE OR DASHBOARD SCREENSHOT HERE -->
<!-- Suggested file: docs/assets/hookpilot-dashboard.png -->

<p align="center">
  <img src="docs/assets/hookpilot-dashboard.png" alt="HookPilot Dashboard Preview" width="850" />
</p>

## Overview

Webhooks are an essential way for applications to communicate with external systems. But delivering them reliably is harder than simply making an HTTP request.

HookPilot's API accepts and stores events and manages destinations and delivery records.

**HookPilot** provides a centralized API for accepting events and managing webhook destinations.

Webhook execution is outside the API service. Queued delivery records require a separate delivery service to send requests to receiver endpoints.

### Why HookPilot?

- Event ingestion and destination management.
- Persistent event and delivery records.

## How It Works

1. An application publishes an event to HookPilot.
2. The API validates and stores the event.
3. The API creates queued delivery records and transactional outbox rows for matching destinations.
4. A separate delivery service is required to consume the outbox and send webhooks. The API does not send them.

## Architecture

<!-- ADD A HIGH-QUALITY ARCHITECTURE IMAGE HERE -->
<!-- Suggested file: docs/assets/hookpilot-architecture.png -->

<details>
<summary>View system architecture diagram</summary>

```mermaid
flowchart TD
    A[Client Application] --> B[HookPilot API]
    B --> C[(PostgreSQL)]
    C --> D[Transactional Outbox]

```

</details>

### Core Components

| Component | Responsibility |
|---|---|
| API Service | Accepts events and manages endpoints |
| PostgreSQL | Persistent event, delivery, and outbox storage |
| Monitoring | Tracks system health and performance |

## Features

> Features below describe the intended scope. Implementation status will be updated as development progresses.

| Feature | Status |
|---|---|
| Event ingestion API | 🔄 Planned |
| Endpoint management | 🔄 Planned |
| Asynchronous delivery | 🔄 Planned |
| Automatic retries | 🔄 Planned |
| Exponential backoff | 🔄 Planned |
| Dead-letter queue | 🔄 Planned |
| HMAC signatures | 🔄 Planned |
| Idempotency support | 🔄 Planned |
| Delivery history | 🔄 Planned |
| Tenant isolation | 🔄 Planned |
| Metrics and monitoring | 🔄 Planned |

## Technology Stack

<p align="center">
  <img src="https://skillicons.dev/icons?i=go,nodejs,ts,postgres,redis,docker,prometheus,grafana" alt="Technology stack" />
</p>

| Layer | Technology |
|---|---|
| API | Node.js, TypeScript, Express |
| Database | PostgreSQL |
| Containerization | Docker |
| Metrics | Prometheus |
| Dashboards | Grafana |

## Quick Start

> **Development status:** HookPilot is under development. Complete setup instructions will be added after the first working release.

### Prerequisites

- Go
- Node.js and npm
- Docker and Docker Compose
- Git

### Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/hookpilot.git
cd hookpilot
```

### Start the services

```bash
# Available after Docker Compose configuration is implemented
docker compose up --build
```

### Apply API database migrations

Run these commands from `apps/api` after configuring `.env` and starting PostgreSQL:

```bash
npm run db:migrate
```

When the TypeScript schema changes, generate a migration, review the SQL, and apply it:

```bash
npm run db:generate
npm run db:migrate
```

The initial migration creates the current schema in a fresh database. It does not
convert databases created from the older `docs/schema.sql`; those databases need
a reviewed migration before applying the generated initial migration.

### Verify the API

```bash
curl http://localhost:8080/health
```

## Example: Publishing an Event

The following illustrates the intended API usage. The endpoint and request schema are proposed and may change during implementation.

```bash
curl -X POST http://localhost:8080/api/v1/events \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{
    "event_type": "order.created",
    "payload": {
      "order_id": "order_123",
      "amount": 1499
    }
  }'
```

HookPilot accepts and persists the event, queued delivery records, and outbox work for configured endpoints. The API does not send webhook requests.

## Reliability and Engineering

The API focuses on these responsibilities:

- **Tenant isolation:** Prevent one customer's traffic from affecting others.



## Documents

- [API Design](docs/API_DESIGN.md) — REST resources, request/response contracts, authentication, idempotency, errors, and operational endpoints.
- [Database Design](docs/DATABASE_DESIGN.md) — PostgreSQL entities, relationships, constraints, indexes, retention, and transaction boundaries.
- [Architecture](docs/ARCHITECTURE.md) — current API service responsibilities and boundaries.
- [Initial PostgreSQL Schema](docs/schema.sql) — a starting DDL implementation for the core data model.

## Engineering Challenges

Some of the problems this project aims to explore:

- How do we prevent duplicate event processing?
- How do we isolate tenants fairly?
- How do we protect the system against malicious webhook URLs?

## Contributing

Contributions, ideas, and feedback are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Add or update tests.
5. Open a pull request.

## License

<!-- Add LICENSE file and update this section when the license is selected. -->

License information will be added.

---

<p align="center">
  <strong>HookPilot</strong>
  <br />
  Reliable delivery. Resilient systems.
</p>

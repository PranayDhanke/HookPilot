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

Endpoints can become unavailable. Networks can fail. Workers can crash. Events can be delivered more than once.

**HookPilot** aims to solve these problems by providing a centralized platform for accepting, managing, and delivering webhook events.

It is designed to handle asynchronous delivery, automatic retries, failure recovery, event tracking, and secure communication.

### Why HookPilot?

- Reliable asynchronous event delivery.
- Automatic retries for failed requests.
- Distributed workers for parallel processing.
- Persistent event and delivery records.
- Secure webhook signatures.
- Visibility into delivery attempts and failures.

## How It Works

1. An application publishes an event to HookPilot.
2. The API validates and stores the event.
3. An outbox relay publishes pending work to Redis Streams.
4. Go workers consume events and deliver HTTP requests.
5. Delivery results are recorded.
6. Failed deliveries are retried according to the configured policy.

## Architecture

<!-- ADD A HIGH-QUALITY ARCHITECTURE IMAGE HERE -->
<!-- Suggested file: docs/assets/hookpilot-architecture.png -->

<details>
<summary>View system architecture diagram</summary>

```mermaid
flowchart TD
    A[Client Application] --> B[HookPilot API]
    B --> C[(PostgreSQL)]
    C --> D[Outbox Relay]
    D --> E[Redis Streams]
    E --> F[Go Delivery Workers]
    F --> G[Customer Endpoints]
    F --> H[Delivery Results]
    H --> C
    F --> I[Retry Scheduler]
    I --> E
```

</details>

### Core Components

| Component | Responsibility |
|---|---|
| API Service | Accepts events and manages endpoints |
| PostgreSQL | Persistent event and delivery storage |
| Outbox Relay | Publishes committed events to the queue |
| Redis Streams | Distributes delivery tasks |
| Go Workers | Executes webhook requests |
| Retry Scheduler | Schedules failed deliveries |
| Monitoring | Tracks system health and performance |

## Features

> Features below describe the intended scope. Implementation status will be updated as development progresses.

| Feature | Status |
|---|---|
| Event ingestion API | 🔄 Planned |
| Endpoint management | 🔄 Planned |
| Asynchronous delivery | 🔄 Planned |
| Distributed workers | 🔄 Planned |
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
| Delivery Workers | Go |
| Database | PostgreSQL |
| Message Queue | Redis Streams |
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

HookPilot will accept the event, persist it, and process it asynchronously for delivery to configured endpoints.

## Reliability and Engineering

Webhook delivery involves more than HTTP requests. HookPilot is being designed around the following engineering principles:

- **At-least-once delivery:** Events may be delivered more than once; receivers should support idempotency.
- **Transactional outbox:** Avoid losing events between database commits and queue publishing.
- **Retry strategy:** Recover from temporary failures using exponential backoff.
- **Worker recovery:** Recover tasks left pending after worker failures.
- **Dead-letter handling:** Isolate events that exhaust their retry policy.
- **Tenant isolation:** Prevent one customer's traffic from affecting others.
- **Secure delivery:** Sign requests and validate destination URLs to reduce security risks.



## Documents

- [API Design](docs/API_DESIGN.md) — REST resources, request/response contracts, authentication, idempotency, errors, and operational endpoints.
- [Database Design](docs/DATABASE_DESIGN.md) — PostgreSQL entities, relationships, constraints, indexes, retention, and transaction boundaries.
- [Architecture](docs/ARCHITECTURE.md) — components, event lifecycle, outbox, Redis Streams, retries, failure recovery, and observability.
- [Initial PostgreSQL Schema](docs/schema.sql) — a starting DDL implementation for the core data model.

## Engineering Challenges

Some of the problems this project aims to explore:

- How do we prevent duplicate event processing?
- How do we recover work after a worker crashes?
- How do we ensure events are not lost during queue failures?
- How do we prevent retry storms?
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
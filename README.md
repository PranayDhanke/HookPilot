# HookPilot

<p align="center">
  <img src="docs/images/readmeLogo.png" alt="HookPilot logo" width="150" />
</p>

<h3 align="center">Reliable webhook delivery infrastructure</h3>

<p align="center">
  Accept events, deliver signed webhooks in the background, and inspect every delivery from one dashboard.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/project-complete-2ea44f" alt="Project complete" />
  <img src="https://img.shields.io/badge/Go-worker-00ADD8?logo=go&logoColor=white" alt="Go worker" />
  <img src="https://img.shields.io/badge/TypeScript-API-3178C6?logo=typescript&logoColor=white" alt="TypeScript API" />
  <img src="https://img.shields.io/badge/Prometheus-metrics-E6522C?logo=prometheus&logoColor=white" alt="Prometheus metrics" />
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#test-the-delivery-flow">Test the delivery flow</a> ·
  <a href="docs/SHOWCASE.md">Demo and screenshots</a>
</p>

---

<p align="center">
  <img src="docs/images/dashboard.png" alt="HookPilot dashboard" width="900" />
</p>

## Overview

HookPilot is a webhook delivery platform with a TypeScript API, a Go delivery worker, a dashboard, and Prometheus monitoring. It accepts events, stores delivery work durably, sends signed HTTP requests asynchronously, retries temporary failures, and keeps delivery history available for inspection and replay.

## Implemented features

The core project features are implemented:

- [x] Workspace and environment based organization, API keys, destinations, and event subscriptions.
- [x] Event ingestion with request validation and optional idempotency keys.
- [x] PostgreSQL transactional outbox so accepted delivery work survives API or worker restarts.
- [x] Redis Streams relay and consumer group for asynchronous delivery.
- [x] HMAC-SHA256 webhook signatures with timestamp and delivery headers.
- [x] Automatic retries with exponential backoff and jitter; final failures are written to a dead-letter stream.
- [x] Delivery attempt history, status inspection, and dashboard replay.
- [x] Destination URL checks that reject private network addresses in production.
- [x] Prometheus metrics for API traffic and Go worker delivery and outbox activity, with a provisioned Grafana dashboard.
- [x] Docker Compose deployment for the API, worker, dashboard, PostgreSQL, Redis, Prometheus, and Grafana.

## Architecture

```mermaid
flowchart LR
    Producer[Producer app] -->|Event API| API[TypeScript API]
    Dashboard[Web dashboard] --> API
    API -->|Atomic event, delivery, outbox write| DB[(PostgreSQL)]
    DB -->|Claim pending outbox rows| Relay[Go worker: relay]
    Relay -->|Publish| Stream[(Redis Streams)]
    Stream -->|Consume| Worker[Go worker: delivery]
    Worker -->|Signed webhook POST| Destination[Your endpoint]
    Worker -->|Attempts, status, retry schedule| DB
    DB -->|Due retry and expired lease recovery| Scheduler[Go worker: retry scheduler]
    Scheduler --> DB
    Prometheus[Prometheus] -->|Scrape /metrics| API
    Prometheus -->|Scrape /metrics| Worker
    Grafana[Grafana] --> Prometheus
```

The API commits event, delivery, and outbox records together. The worker relays outbox records to Redis, sends webhook requests, and records outcomes. Scheduled retries return through PostgreSQL's outbox path. Delivery is at least once, so receiver endpoints should deduplicate using `X-HookPilot-Delivery-ID`.

## Run locally

### Requirements

- Docker Engine and Docker Compose
- Git

### Start the complete stack

```sh
git clone https://github.com/PranayDhanke/HookPilot.git
cd HookPilot
cp deployment/.env.example deployment/.env
```

Edit `deployment/.env` and set strong values for `POSTGRES_PASSWORD` and `GRAFANA_ADMIN_PASSWORD`. Set `JWT_SECRET` to at least 32 characters and `HMAC_SECRET` to exactly 64 hexadecimal characters. Then start the stack:

```sh
docker compose --env-file deployment/.env -f deployment/docker-compose.yml up --build -d
```

Use the command above for the complete application. The root `docker-compose.yaml` starts only PostgreSQL, Redis, Prometheus, and Grafana for local service development; it does not start the API or worker.

Open the dashboard at [http://localhost](http://localhost). The stack runs database migrations before starting the API and worker.

| Service | Local address |
|---|---|
| Dashboard and API | [http://localhost](http://localhost) |
| API metrics | [http://localhost/metrics](http://localhost/metrics) |
| Prometheus | [http://localhost:9090](http://localhost:9090) |
| Grafana | [http://localhost:3002](http://localhost:3002) |
| Worker metrics | `http://worker:9091/metrics` inside the Compose network; scraped by Prometheus |

The initial Grafana login is `admin` and the password is `GRAFANA_ADMIN_PASSWORD` from `deployment/.env`. See [deployment instructions](deployment/README.md) for configuration and shutdown details.

## Test the delivery flow

The repository includes a Node event producer and a Go webhook receiver. Together they exercise a real delivery: the producer submits an event, HookPilot queues it, and the receiver validates the HMAC signature and logs the delivery.

**[Open the test server walkthrough](test%20servers/README.md)** for setup steps, environment variables, the HTTPS tunnel requirement, and example requests.

## Tests

Run the API unit and HTTP integration tests:

```sh
cd apps/api
npm ci
npm test
```

Run the Go worker tests:

```sh
cd apps/worker
go test ./...
```

The API also includes an event-ingestion load test and a full API-to-worker end-to-end test. The Go worker includes an opt-in Redis Streams benchmark. Requirements and commands are documented in [API test instructions](apps/api/tests/README.md) and [worker test instructions](apps/worker/tests/README.md). Use disposable services for integration, load, and end-to-end tests.

## Demo and screenshots

See the [HookPilot demo and evidence gallery](docs/SHOWCASE.md) for the video slot and places to add unit, integration, load, dashboard, delivery, and Grafana screenshots.

## Project documentation

- [Deployment guide](deployment/README.md)
- [Test server walkthrough](test%20servers/README.md)
- [Showcase and screenshot gallery](docs/SHOWCASE.md)
- [API design](docs/API_DESIGN.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [Architecture notes](docs/ARCHITECTURE.md)
- [API test instructions](apps/api/tests/README.md)
- [Worker test instructions](apps/worker/tests/README.md)

---

<p align="center"><strong>HookPilot</strong><br />Reliable delivery. Resilient systems.</p>

# Docker deployment

This Compose stack builds the API, Go delivery worker, and dashboard from Alpine-based multi-stage images. Nginx serves the dashboard and forwards `/api/` and `/metrics` to the API. Prometheus scrapes both the API and worker internally; worker metrics are exposed at `http://worker:9091/metrics` on the Compose network. Grafana loads the existing HookPilot dashboard and provisioned Prometheus data source. PostgreSQL and Redis stay on the private Compose network and persist data in named volumes.

## Start

From the repository root:

```sh
cp deployment/.env.example deployment/.env
```

Set `POSTGRES_PASSWORD` to a strong value, `JWT_SECRET` to at least 32 characters, and `HMAC_SECRET` to exactly 64 hexadecimal characters. Then start the stack:

```sh
docker compose --env-file deployment/.env -f deployment/docker-compose.yml up --build -d
```

Open `http://localhost` (or the configured `HTTP_PORT`) for the dashboard. API metrics are available at `http://localhost/metrics`; Prometheus UI is at `http://localhost:9090`, and the preloaded API and worker dashboard is at `http://localhost:3002/d/hookpilot-overview/hookpilot-service-overview`. The Grafana login defaults to `admin` and the `GRAFANA_ADMIN_PASSWORD` value in `.env`; change it before deployment. Ports can be changed with `PROMETHEUS_PORT` and `GRAFANA_PORT`.

The one-shot migration service completes before the API and worker start. Database, Redis, Prometheus, and Grafana data remain in Compose-managed volumes.

To stop the stack without deleting data:

```sh
docker compose --env-file deployment/.env -f deployment/docker-compose.yml down
```

For a destructive reset that also deletes persisted data, add `-v` to `down`.

# HookPilot metrics

The API exposes Prometheus text metrics at `http://localhost:3000/metrics`.
The dashboard page reads that endpoint through its authenticated Next.js API
proxy. Prometheus scrapes the API every 15 seconds and Grafana loads the
provisioned HookPilot dashboard and Prometheus data source.

Start Prometheus and Grafana with `docker compose up -d prometheus grafana`.
The local Grafana URL is `http://localhost:3002`; set
`NEXT_PUBLIC_GRAFANA_URL=http://localhost:3002/d/hookpilot-overview/hookpilot-api-overview`
in `apps/dashboard/.env.local` to show the dashboard link in HookPilot.

The Compose defaults are intended for local development. Set
`GRAFANA_ADMIN_USER` and `GRAFANA_ADMIN_PASSWORD` in the Compose environment
before exposing Grafana beyond the local machine. Prometheus targets the API at
`host.docker.internal:3000`; change `monitoring/prometheus.yml` if the API runs
at another address or port.

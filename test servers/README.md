# HookPilot webhook simulation

These two servers exercise the real HookPilot flow. The Node producer sends an event to HookPilot using an API key. HookPilot stores and queues it; the Go receiver accepts the outgoing webhook and verifies its HookPilot signature.

## 1. Create an API key

Create an API key in the HookPilot dashboard for the environment you want to test. Set it in the Node producer's environment below.

Start the Node producer from the repository root:

```sh
HOOKPILOT_API_KEY='paste-your-hookpilot-api-key' node "test servers/node/sender.mjs"
```

It sends events to `http://localhost/api/v1/events` by default. Override `HOOKPILOT_API_URL` if HookPilot is hosted elsewhere. You can subscribe to `simulation.ping` directly when creating the destination; no seed event is needed.

## 2. Create the webhook destination

Expose the Go receiver port using a public HTTPS tunnel (for example, point a tunnel at `localhost:8081`). HookPilot's worker runs in Docker and cannot reach a host-local receiver directly; the worker also blocks private destination IPs outside local development.

In the HookPilot dashboard, create a destination using the tunnel URL ending in `/webhooks`. Add `simulation.ping` under “Listen for events” and save the signing secret shown when the destination is created. Set the secret as `DESTINATION_SIGNING_SECRET` when starting the Go server.

## 3. Run the receiver and send a delivery

Start the Go receiver from the repository root:

```sh
DESTINATION_SIGNING_SECRET='paste-the-destination-signing-secret' \
go run "test servers/go/receiver.go"
```

Send another event through the Node producer:

```sh
curl -i http://localhost:8080/send \
  -H 'Content-Type: application/json' \
  -d '{"event_type":"simulation.ping","payload":{"message":"delivered through HookPilot"}}'
```

The producer should receive HookPilot's accepted response. The Go terminal should log the resulting delivery. Check the Events and Deliveries pages in the dashboard for the persisted event and delivery status. Both servers have a `/health` endpoint. Use test credentials only and do not commit API keys or signing secrets.

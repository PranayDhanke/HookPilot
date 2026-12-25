import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { after, before, test } from "node:test";
import app from "../../src/app";

let server: Server;
let baseUrl: string;

before(async () => {
  server = createServer(app);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("test server did not bind a TCP port");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (!server?.listening) return;
  server.close();
  await once(server, "close");
});

test("serves liveness and the API root over HTTP", async () => {
  const [liveResponse, rootResponse] = await Promise.all([
    fetch(`${baseUrl}/api/v1/health/live`),
    fetch(`${baseUrl}/`),
  ]);

  assert.equal(liveResponse.status, 200);
  assert.deepEqual(await liveResponse.json(), { success: true, status: "live" });
  assert.equal(rootResponse.status, 200);
  assert.match(rootResponse.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/i);
});

test("rejects an unauthenticated event publish before database access", async () => {
  const response = await fetch(`${baseUrl}/api/v1/events`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ event_type: "order.created", payload: { order_id: "ord_1" } }),
  });

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { success: false, message: "Missing or invalid API key" });
});

test("rejects malformed JSON with a client error response", async () => {
  const response = await fetch(`${baseUrl}/api/v1/events`, {
    method: "POST",
    headers: { authorization: "Bearer invalid", "content-type": "application/json" },
    body: "{invalid-json",
  });

  assert.equal(response.status, 400);
});

import { createServer } from "node:http";

const port = Number(process.env.NODE_PORT ?? 8080);
const apiBase = (process.env.HOOKPILOT_API_URL ?? "http://localhost:3000").replace(/\/$/, "");
const apiKey = process.env.HOOKPILOT_API_KEY;

if (!apiKey) {
  throw new Error("Set HOOKPILOT_API_KEY to an API key created in HookPilot.");
}

const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok", server: "event-producer" }));
    return;
  }

  if (request.method !== "POST" || request.url !== "/send") {
    response.writeHead(404, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "not_found" }));
    return;
  }

  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > 1024 * 1024) {
        response.writeHead(413, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: "payload_too_large" }));
        return;
      }
      chunks.push(chunk);
    }

    const body = Buffer.concat(chunks);
    JSON.parse(body.toString("utf8"));
    const upstream = await fetch(`${apiBase}/api/v1/events`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    const upstreamBody = await upstream.text();
    response.writeHead(upstream.status, {
      "content-type": upstream.headers.get("content-type") ?? "application/json",
    });
    response.end(upstreamBody);
  } catch (error) {
    const status = error instanceof SyntaxError ? 400 : 502;
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify({
      error: status === 400 ? "invalid_json" : "hookpilot_api_unavailable",
    }));
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Event producer listening on http://127.0.0.1:${port}`);
  console.log(`Forwarding events to ${apiBase}/api/v1/events`);
});

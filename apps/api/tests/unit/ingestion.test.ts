import assert from "node:assert/strict";
import { test } from "node:test";
import { generateApiKey, getApiHashKey } from "../../src/utils/api-key";
import { publishEventSchema } from "../../src/modules/events/ingestion/ingestion.schema";

test("accepts a valid event and trims its event type", () => {
  const result = publishEventSchema.safeParse({
    event_type: " order.created ",
    payload: { order_id: "ord_123", nested: { amount: 12 } },
    occurred_at: "2026-12-25T10:00:00Z",
  });

  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.event_type, "order.created");
});

test("rejects malformed event types, non-object payloads, and unknown fields", () => {
  assert.equal(publishEventSchema.safeParse({ event_type: "", payload: {} }).success, false);
  assert.equal(publishEventSchema.safeParse({ event_type: "order created", payload: {} }).success, false);
  assert.equal(publishEventSchema.safeParse({ event_type: "order.created", payload: [] }).success, false);
  assert.equal(publishEventSchema.safeParse({ event_type: "order.created", payload: {}, environment_id: "client-controlled" }).success, false);
});

test("generates environment-prefixed API keys and verifies their HMAC", () => {
  for (const environment of ["development", "production"] as const) {
    const generated = generateApiKey(environment);
    assert.match(generated.rawKey, environment === "development" ? /^hp_test_/ : /^hp_live_/);
    assert.equal(generated.keyPrefix, generated.rawKey.slice(0, 24));
    assert.equal(generated.keyHash, getApiHashKey(generated.rawKey));
  }
});

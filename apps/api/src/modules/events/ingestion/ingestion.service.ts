import { createHash } from "node:crypto";
import { AppError } from "../../../utils/AppError";
import { insertEventAndDeliveries } from "./ingestion.repository";

export async function publishEvent(input: {
  environmentId: string;
  eventType: string;
  payload: Record<string, unknown>;
  occurredAt?: string;
  idempotencyKey?: string;
}) {
  const canonical = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(canonical)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, child]) => [key, canonical(child)]),
          )
        : value;
        
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify(
        canonical({
          eventType: input.eventType,
          payload: input.payload,
          occurredAt: input.occurredAt ?? null,
        }),
      ),
    )
    .digest("hex");

  const result = await insertEventAndDeliveries({ ...input, requestHash });
  if (result.kind === "idempotency_conflict")
    throw new AppError(
      409,
      "This idempotency key was already used with a different request.",
      { code: "idempotency_key_reused" },
    );
  if (result.kind === "insert_failed")
    throw new AppError(500, "Could not accept event");
  return result.response;
}

import { createHash } from "node:crypto";
import { AppError } from "../../utils/AppError";
import {
  deleteEventRecord,
  findEvent,
  insertEventAndDeliveries,
  listEventTypes,
  listEvents,
  replaceSubscriptions,
  subscriptions,
  updateEventRecord,
} from "./events.repository";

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

export async function getEventFeed(input: Parameters<typeof listEvents>[0]) {
  const page = await listEvents(input);
  if (!page.cursorFound)
    throw new AppError(
      400,
      "starting_after event was not found in this environment",
    );
  return {
    data: page.rows,
    has_more: page.hasMore,
    next_cursor: page.hasMore ? (page.rows.at(-1)?.id ?? null) : null,
  };
}

export async function getEventDetail(environmentId: string, id: string) {
  const event = await findEvent(environmentId, id);
  if (!event) throw new AppError(404, "Event not found");
  return event;
}

export async function updateEvent(
  environmentId: string,
  id: string,
  input: { payload?: Record<string, unknown>; occurredAt?: string | null },
) {
  const result = await updateEventRecord(environmentId, id, input);
  if (result === "not_found") throw new AppError(404, "Event not found");
  if (result === "delivery_started")
    throw new AppError(409, "Events can only be modified before delivery starts.");
  return { id };
}

export async function deleteEvent(environmentId: string, id: string) {
  const result = await deleteEventRecord(environmentId, id);
  if (result === "not_found") throw new AppError(404, "Event not found");
  if (result === "delivery_started")
    throw new AppError(409, "Events can only be deleted before delivery starts.");
  return { id, deleted: true };
}

export const getEventTypes = listEventTypes;

export async function getDestinationSubscriptions(
  environmentId: string,
  destinationId: string,
) {
  const result = await subscriptions(environmentId, destinationId);
  if (!result) throw new AppError(404, "Destination not found");
  return result;
}

export async function setDestinationSubscriptions(
  environmentId: string,
  destinationId: string,
  eventTypes: string[],
) {
  const result = await replaceSubscriptions(
    environmentId,
    destinationId,
    eventTypes,
  );
  if (!result) throw new AppError(404, "Destination not found");
  return result;
}

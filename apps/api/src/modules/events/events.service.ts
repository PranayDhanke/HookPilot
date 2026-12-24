import { AppError } from "../../utils/AppError";
import {
  deleteEventRecord,
  findEvent,
  listEventTypes,
  listEvents,
  replaceSubscriptions,
  subscriptions,
  updateEventRecord,
} from "./events.repository";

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

import { and, desc, eq, exists, gt, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "../../config/database";
import {
  destinationSubscriptions,
  destinations,
  deliveries,
  events,
  outboxEvents,
} from "../../lib/schema";

export async function updateEventRecord(
  environmentId: string,
  id: string,
  input: {
    payload?: Record<string, unknown>;
    occurredAt?: string | null;
  },
) {
  return db.transaction(async (tx) => {
    const [event] = await tx
      .select({ id: events.id })
      .from(events)
      .where(
        and(
          eq(events.id, id),
          eq(events.environmentId, environmentId),
          isNull(events.deletedAt),
        ),
      )
      .for("update")
      .limit(1);

    if (!event) return "not_found" as const;
    const related = await tx
      .select({
        status: deliveries.status,
        attemptCount: deliveries.attemptCount,
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.eventId, id),
          eq(deliveries.environmentId, environmentId),
        ),
      )
      .for("update");
    if (
      related.some(
        (delivery) =>
          delivery.status !== "queued" || delivery.attemptCount !== 0,
      )
    )
      return "delivery_started" as const;
    await tx
      .update(events)
      .set({
        ...(input.payload !== undefined ? { payload: input.payload } : {}),
        ...(input.occurredAt !== undefined
          ? { occurredAt: input.occurredAt ? new Date(input.occurredAt) : null }
          : {}),
      })
      .where(eq(events.id, id));
    return "updated" as const;
  });
}

export async function deleteEventRecord(environmentId: string, id: string) {
  return db.transaction(async (tx) => {
    const [event] = await tx
      .select({ id: events.id })
      .from(events)
      .where(
        and(
          eq(events.id, id),
          eq(events.environmentId, environmentId),
          isNull(events.deletedAt),
        ),
      )
      .for("update")
      .limit(1);
    if (!event) return "not_found" as const;
    const related = await tx
      .select({
        status: deliveries.status,
        attemptCount: deliveries.attemptCount,
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.eventId, id),
          eq(deliveries.environmentId, environmentId),
        ),
      )
      .for("update");
    if (
      related.some(
        (delivery) =>
          delivery.status !== "queued" || delivery.attemptCount !== 0,
      )
    )
      return "delivery_started" as const;
    if (related.length) {
      await tx
        .update(deliveries)
        .set({ status: "cancelled", updatedAt: new Date() })
        .where(
          and(
            eq(deliveries.eventId, id),
            eq(deliveries.environmentId, environmentId),
          ),
        );
      await tx
        .delete(outboxEvents)
        .where(
          and(
            eq(outboxEvents.eventId, id),
            eq(outboxEvents.environmentId, environmentId),
          ),
        );
    }
    await tx
      .update(events)
      .set({ deletedAt: new Date() })
      .where(eq(events.id, id));
    return "deleted" as const;
  });
}

// Return the environment's paginated event feed with its aggregate delivery count.
export async function listEvents(input: {
  environmentId: string;
  limit: number;
  startingAfter?: string;
  eventType?: string;
  status?: string;
  destinationId?: string;
  createdAfter?: string;
  createdBefore?: string;
}) {
  const cursor = input.startingAfter
    ? (
        await db
          .select({ id: events.id, createdAt: events.createdAt })
          .from(events)
          .where(
            and(
              eq(events.id, input.startingAfter),
              eq(events.environmentId, input.environmentId),
              isNull(events.deletedAt),
            ),
          )
          .limit(1)
      )[0]
    : undefined;
  const conditions = [
    eq(events.environmentId, input.environmentId),
    isNull(events.deletedAt),
  ];
  if (input.eventType) conditions.push(eq(events.eventType, input.eventType));
  if (input.status || input.destinationId)
    conditions.push(
      exists(
        db
          .select({ one: sql`1` })
          .from(deliveries)
          .where(
            and(
              eq(deliveries.eventId, events.id),
              eq(deliveries.environmentId, input.environmentId),
              ...(input.status ? [eq(deliveries.status, input.status)] : []),
              ...(input.destinationId
                ? [eq(deliveries.destinationId, input.destinationId)]
                : []),
            ),
          ),
      ),
    );
  if (input.createdAfter)
    conditions.push(gt(events.createdAt, new Date(input.createdAfter)));
  if (input.createdBefore)
    conditions.push(lt(events.createdAt, new Date(input.createdBefore)));
  if (cursor)
    conditions.push(
      or(
        lt(events.createdAt, cursor.createdAt),
        and(eq(events.createdAt, cursor.createdAt), lt(events.id, cursor.id)),
      )!,
    );
  const rows = await db
    .select({
      id: events.id,
      eventType: events.eventType,
      createdAt: events.createdAt,
      occurredAt: events.occurredAt,
    })
    .from(events)
    .where(and(...conditions))
    .orderBy(desc(events.createdAt), desc(events.id))
    .limit(input.limit + 1);
  return {
    rows: rows.slice(0, input.limit),
    hasMore: rows.length > input.limit,
    cursorFound: !input.startingAfter || !!cursor,
  };
}

export async function findEvent(environmentId: string, id: string) {
  const [event] = await db
    .select({
      id: events.id,
      eventType: events.eventType,
      payload: events.payload,
      source: events.source,
      occurredAt: events.occurredAt,
      createdAt: events.createdAt,
    })
    .from(events)
    .where(
      and(
        eq(events.id, id),
        eq(events.environmentId, environmentId),
        isNull(events.deletedAt),
      ),
    )
    .limit(1);
  if (!event) return null;
  const related = await db
    .select({
      id: deliveries.id,
      destinationId: deliveries.destinationId,
      destinationName: destinations.name,
      status: deliveries.status,
      attemptCount: deliveries.attemptCount,
      createdAt: deliveries.createdAt,
      deliveredAt: deliveries.deliveredAt,
    })
    .from(deliveries)
    .innerJoin(destinations, eq(deliveries.destinationId, destinations.id))
    .where(
      and(
        eq(deliveries.eventId, id),
        eq(deliveries.environmentId, environmentId),
      ),
    );
  return { ...event, deliveries: related };
}

// Return event types used by this environment through either events or subscriptions.
export async function listEventTypes(environmentId: string) {
  const [used, subscribed] = await Promise.all([
    db
      .selectDistinct({ eventType: events.eventType })
      .from(events)
      .where(
        and(eq(events.environmentId, environmentId), isNull(events.deletedAt)),
      ),
    db
      .selectDistinct({ eventType: destinationSubscriptions.eventType })
      .from(destinationSubscriptions)
      .innerJoin(
        destinations,
        eq(destinationSubscriptions.destinationId, destinations.id),
      )
      .where(
        and(
          eq(destinations.environmentId, environmentId),
          isNull(destinations.deletedAt),
        ),
      ),
  ]);
  return [
    ...new Set([...used, ...subscribed].map((row) => row.eventType)),
  ].sort();
}

export async function subscriptions(
  environmentId: string,
  destinationId: string,
) {
  const [destination] = await db
    .select({ id: destinations.id })
    .from(destinations)
    .where(
      and(
        eq(destinations.id, destinationId),
        eq(destinations.environmentId, environmentId),
        isNull(destinations.deletedAt),
      ),
    )
    .limit(1);
  if (!destination) return null;
  const rows = await db
    .select({ eventType: destinationSubscriptions.eventType })
    .from(destinationSubscriptions)
    .where(eq(destinationSubscriptions.destinationId, destinationId));
  return rows.map((row) => row.eventType);
}

export async function replaceSubscriptions(
  environmentId: string,
  destinationId: string,
  eventTypes: string[],
) {
  return db.transaction(async (tx) => {
    const [destination] = await tx
      .select({ id: destinations.id })
      .from(destinations)
      .where(
        and(
          eq(destinations.id, destinationId),
          eq(destinations.environmentId, environmentId),
          isNull(destinations.deletedAt),
        ),
      )
      .limit(1);
    if (!destination) return null;
    await tx
      .delete(destinationSubscriptions)
      .where(eq(destinationSubscriptions.destinationId, destinationId));
    if (eventTypes.length)
      await tx
        .insert(destinationSubscriptions)
        .values(eventTypes.map((eventType) => ({ destinationId, eventType })));
    return eventTypes;
  });
}

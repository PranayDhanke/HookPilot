import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { db } from "../../config/database";
import {
  destinationSubscriptions,
  destinations,
  deliveries,
  events,
  outboxEvents,
} from "../../lib/schema";

// Read only live destinations from the requested environment.
export async function listDestinations(
  environmentId: string,
  input: { limit: number; startingAfter?: string },
) {
  const cursor = input.startingAfter
    ? (
        await db
          .select({ id: destinations.id, createdAt: destinations.createdAt })
          .from(destinations)
          .where(
            and(
              eq(destinations.id, input.startingAfter),
              eq(destinations.environmentId, environmentId),
              isNull(destinations.deletedAt),
            ),
          )
          .limit(1)
      )[0]
    : undefined;
  const conditions = [
    eq(destinations.environmentId, environmentId),
    isNull(destinations.deletedAt),
  ];
  if (cursor)
    conditions.push(
      or(
        lt(destinations.createdAt, cursor.createdAt),
        and(
          eq(destinations.createdAt, cursor.createdAt),
          lt(destinations.id, cursor.id),
        ),
      )!,
    );
  const rows = await db
    .select({
      id: destinations.id,
      environmentId: destinations.environmentId,
      name: destinations.name,
      url: destinations.url,
      description: destinations.description,
      status: destinations.status,
      createdAt: destinations.createdAt,
      updatedAt: destinations.updatedAt,
    })
    .from(destinations)
    .where(and(...conditions))
    .orderBy(desc(destinations.createdAt), desc(destinations.id))
    .limit(input.limit + 1);
  return {
    rows: rows.slice(0, input.limit),
    hasMore: rows.length > input.limit,
    cursorFound: !input.startingAfter || !!cursor,
  };
}

export async function findDestination(environmentId: string, id: string) {
  const [row] = await db
    .select({
      id: destinations.id,
      environmentId: destinations.environmentId,
      name: destinations.name,
      url: destinations.url,
      description: destinations.description,
      status: destinations.status,
      createdAt: destinations.createdAt,
      updatedAt: destinations.updatedAt,
    })
    .from(destinations)
    .where(
      and(
        eq(destinations.environmentId, environmentId),
        eq(destinations.id, id),
        isNull(destinations.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function insertDestination(input: {
  environmentId: string;
  name: string;
  url: string;
  description: string | null;
  signingSecretCiphertext: string;
  eventTypes: string[];
}) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(destinations)
      .values({
        environmentId: input.environmentId,
        name: input.name,
        url: input.url,
        description: input.description,
        signingSecretCiphertext: input.signingSecretCiphertext,
      })
      .returning({
        id: destinations.id,
        environmentId: destinations.environmentId,
        name: destinations.name,
        url: destinations.url,
        description: destinations.description,
        status: destinations.status,
        createdAt: destinations.createdAt,
        updatedAt: destinations.updatedAt,
      });
    if (row && input.eventTypes.length)
      await tx
        .insert(destinationSubscriptions)
        .values(
          input.eventTypes.map((eventType) => ({
            destinationId: row.id,
            eventType,
          })),
        );
    return row ? { ...row, eventTypes: input.eventTypes } : null;
  });
}

export async function updateDestination(
  environmentId: string,
  id: string,
  input: {
    name?: string | undefined;
    url?: string | undefined;
    description?: string | null | undefined;
    status?: "active" | "disabled" | undefined;
  },
) {
  const [row] = await db
    .update(destinations)
    .set({ ...input, updatedAt: new Date() })
    .where(
      and(
        eq(destinations.environmentId, environmentId),
        eq(destinations.id, id),
        isNull(destinations.deletedAt),
      ),
    )
    .returning({
      id: destinations.id,
      environmentId: destinations.environmentId,
      name: destinations.name,
      url: destinations.url,
      description: destinations.description,
      status: destinations.status,
      createdAt: destinations.createdAt,
      updatedAt: destinations.updatedAt,
    });
  return row ?? null;
}

export async function softDeleteDestination(environmentId: string, id: string) {
  const [row] = await db
    .update(destinations)
    .set({ status: "deleted", deletedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(destinations.environmentId, environmentId),
        eq(destinations.id, id),
        isNull(destinations.deletedAt),
      ),
    )
    .returning({
      id: destinations.id,
      environmentId: destinations.environmentId,
    });
  return row ?? null;
}

// Queue one test event for the selected destination within the same transaction.
export async function enqueueDestinationTest(
  environmentId: string,
  destinationId: string,
) {
  return db.transaction(async (tx) => {
    const [destination] = await tx
      .select({ id: destinations.id, status: destinations.status })
      .from(destinations)
      .where(
        and(
          eq(destinations.environmentId, environmentId),
          eq(destinations.id, destinationId),
          isNull(destinations.deletedAt),
        ),
      )
      .limit(1);
    if (!destination) return null;
    if (destination.status !== "active") return { disabled: true as const };
    const [event] = await tx
      .insert(events)
      .values({
        environmentId,
        eventType: "hookpilot.test",
        payload: { test: true, sent_at: new Date().toISOString() },
      })
      .returning({ id: events.id });
    if (!event) return null;
    const [delivery] = await tx
      .insert(deliveries)
      .values({ environmentId, eventId: event.id, destinationId })
      .returning({ id: deliveries.id });
    if (!delivery) return null;
    await tx
      .insert(outboxEvents)
      .values({
        environmentId,
        eventId: event.id,
        deliveryId: delivery.id,
        messageType: "delivery.test.queued",
        payload: { eventId: event.id, deliveryId: delivery.id },
      });
    return { eventId: event.id, deliveryId: delivery.id };
  });
}

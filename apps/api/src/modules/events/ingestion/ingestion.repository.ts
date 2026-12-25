import { and, eq, isNull, lt } from "drizzle-orm";
import { db } from "../../../config/database";
import {
  destinationSubscriptions,
  destinations,
  deliveries,
  events,
  idempotencyKeys,
  outboxEvents,
} from "../../../lib/schema";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

//to insert the event
export async function insertEventAndDeliveries(input: {
  environmentId: string;
  eventType: string;
  payload: Record<string, unknown>;
  occurredAt?: string;
  idempotencyKey?: string;
  requestHash: string;
}) {
  //db transition for acid transition
  return db.transaction(async (tx) => {
    //removes an expired key,
    if (input.idempotencyKey) {
      await tx
        .delete(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.environmentId, input.environmentId),
            eq(idempotencyKeys.idempotencyKey, input.idempotencyKey),
            lt(idempotencyKeys.expiresAt, new Date()),
          ),
        );
      //claim the incoming key for this environment.
      const [claimed] = await tx
        .insert(idempotencyKeys)
        .values({
          environmentId: input.environmentId,
          idempotencyKey: input.idempotencyKey,
          requestHash: input.requestHash,
          expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
        })
        .onConflictDoNothing()
        .returning({ id: idempotencyKeys.id });

      //If the key already exists with the same request hash and a saved response
      if (!claimed) {
        const [previous] = await tx
          .select({
            requestHash: idempotencyKeys.requestHash,
            responseBody: idempotencyKeys.responseBody,
          })
          .from(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.environmentId, input.environmentId),
              eq(idempotencyKeys.idempotencyKey, input.idempotencyKey),
            ),
          )
          .limit(1);
        if (
          !previous ||
          previous.requestHash !== input.requestHash ||
          !previous.responseBody
        )
          return { kind: "idempotency_conflict" as const };
        return {
          kind: "duplicate" as const,
          response: {
            ...(previous.responseBody as {
              event_id: string;
              status: string;
              deliveries_created: number;
            }),
            duplicate: true,
          },
        };
      }
    }

    //Insert the event
    const [event] = await tx
      .insert(events)
      .values({
        environmentId: input.environmentId,
        eventType: input.eventType,
        payload: input.payload,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : null,
      })
      .returning({ id: events.id, createdAt: events.createdAt });
    if (!event) {
      if (input.idempotencyKey)
        await tx
          .delete(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.environmentId, input.environmentId),
              eq(idempotencyKeys.idempotencyKey, input.idempotencyKey),
            ),
          );
      return { kind: "insert_failed" as const };
    }

    //Find matching destinations
    const targets = await tx
      .select({ id: destinations.id })
      .from(destinations)
      .innerJoin(
        destinationSubscriptions,
        eq(destinationSubscriptions.destinationId, destinations.id),
      )
      .where(
        and(
          eq(destinations.environmentId, input.environmentId),
          eq(destinationSubscriptions.eventType, input.eventType),
          eq(destinations.status, "active"),
          isNull(destinations.deletedAt),
        ),
      );

    //inserts a delivery
    let deliveryCount = 0;
    for (const target of targets) {
      const [delivery] = await tx
        .insert(deliveries)
        .values({
          environmentId: input.environmentId,
          eventId: event.id,
          destinationId: target.id,
        })
        .returning({ id: deliveries.id });
      if (!delivery) continue;

      //inserts a delivery in outbox
      await tx.insert(outboxEvents).values({
        environmentId: input.environmentId,
        eventId: event.id,
        deliveryId: delivery.id,
        messageType: "delivery.queued",
        payload: { eventId: event.id, deliveryId: delivery.id },
      });
      deliveryCount += 1;
    }

    //saves the generated event ID and response against that key
    const response = {
      event_id: event.id,
      status: "accepted",
      deliveries_created: deliveryCount,
      duplicate: false,
      created_at: event.createdAt.toISOString(),
    };

    if (input.idempotencyKey)
      await tx
        .update(idempotencyKeys)
        .set({ eventId: event.id, responseStatus: 202, responseBody: response })
        .where(
          and(
            eq(idempotencyKeys.environmentId, input.environmentId),
            eq(idempotencyKeys.idempotencyKey, input.idempotencyKey),
          ),
        );

    return { kind: "created" as const, response };
  });
}

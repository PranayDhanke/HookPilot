import { and, desc, eq, gt, lt, or } from "drizzle-orm";
import { db } from "../../config/database";
import {
  deliveryAttempts,
  deliveries,
  destinations,
  events,
} from "../../lib/schema";

export async function listDeliveries(input: {
  environmentId: string;
  limit: number;
  startingAfter?: string;
  status?: string;
  eventType?: string;
  destinationId?: string;
  createdAfter?: string;
  createdBefore?: string;
}) {
  const cursor = input.startingAfter
    ? (
        await db
          .select({ id: deliveries.id, createdAt: deliveries.createdAt })
          .from(deliveries)
          .where(
            and(
              eq(deliveries.id, input.startingAfter),
              eq(deliveries.environmentId, input.environmentId),
            ),
          )
          .limit(1)
      )[0]
    : undefined;

  const filters = [eq(deliveries.environmentId, input.environmentId)];

  if (input.status) filters.push(eq(deliveries.status, input.status));
  if (input.eventType) filters.push(eq(events.eventType, input.eventType));
  if (input.destinationId)
    filters.push(eq(deliveries.destinationId, input.destinationId));
  if (input.createdAfter)
    filters.push(gt(deliveries.createdAt, new Date(input.createdAfter)));
  if (input.createdBefore)
    filters.push(lt(deliveries.createdAt, new Date(input.createdBefore)));
  if (cursor)
    filters.push(
      or(
        lt(deliveries.createdAt, cursor.createdAt),
        and(
          eq(deliveries.createdAt, cursor.createdAt),
          lt(deliveries.id, cursor.id),
        ),
      )!,
    );

  const rows = await db
    .select({
      id: deliveries.id,
      eventId: deliveries.eventId,
      eventType: events.eventType,
      destinationId: deliveries.destinationId,
      destinationName: destinations.name,
      status: deliveries.status,
      attemptCount: deliveries.attemptCount,
      nextAttemptAt: deliveries.nextAttemptAt,
      lastAttemptAt: deliveries.lastAttemptAt,
      deliveredAt: deliveries.deliveredAt,
      createdAt: deliveries.createdAt,
    })
    .from(deliveries)
    .innerJoin(events, eq(deliveries.eventId, events.id))
    .innerJoin(destinations, eq(deliveries.destinationId, destinations.id))
    .where(and(...filters))
    .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
    .limit(input.limit + 1);

  return {
    rows: rows.slice(0, input.limit),
    hasMore: rows.length > input.limit,
    cursorFound: !input.startingAfter || !!cursor,
  };
}

export async function findDelivery(environmentId: string, id: string) {
  const [row] = await db
    .select({
      id: deliveries.id,
      eventId: deliveries.eventId,
      eventType: events.eventType,
      destinationId: deliveries.destinationId,
      destinationName: destinations.name,
      status: deliveries.status,
      attemptCount: deliveries.attemptCount,
      nextAttemptAt: deliveries.nextAttemptAt,
      lastAttemptAt: deliveries.lastAttemptAt,
      deliveredAt: deliveries.deliveredAt,
      createdAt: deliveries.createdAt,
      lastErrorCode: deliveries.lastErrorCode,
      lastErrorMessage: deliveries.lastErrorMessage,
    })
    .from(deliveries)
    .innerJoin(events, eq(deliveries.eventId, events.id))
    .innerJoin(destinations, eq(deliveries.destinationId, destinations.id))
    .where(
      and(eq(deliveries.id, id), eq(deliveries.environmentId, environmentId)),
    )
    .limit(1);

  return row ?? null;
}

export async function listAttempts(environmentId: string, deliveryId: string) {
  const [delivery] = await db
    .select({ id: deliveries.id })
    .from(deliveries)
    .where(
      and(
        eq(deliveries.id, deliveryId),
        eq(deliveries.environmentId, environmentId),
      ),
    )
    .limit(1);

  if (!delivery) return null;
  return db
    .select({
      id: deliveryAttempts.id,
      attemptNumber: deliveryAttempts.attemptNumber,
      startedAt: deliveryAttempts.startedAt,
      completedAt: deliveryAttempts.completedAt,
      httpStatusCode: deliveryAttempts.httpStatusCode,
      durationMs: deliveryAttempts.durationMs,
      outcome: deliveryAttempts.outcome,
      errorCode: deliveryAttempts.errorCode,
      errorMessage: deliveryAttempts.errorMessage,
      responseExcerpt: deliveryAttempts.responseExcerpt,
    })
    .from(deliveryAttempts)
    .where(eq(deliveryAttempts.deliveryId, deliveryId))
    .orderBy(desc(deliveryAttempts.attemptNumber));
}

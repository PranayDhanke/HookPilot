import { and, eq } from "drizzle-orm";
import { db } from "../../config/database";
import { deliveryReplays, deliveries, outboxEvents } from "../../lib/schema";
import { AppError } from "../../utils/AppError";
import {
  findDelivery,
  listAttempts,
  listDeliveries,
} from "./deliveries.repository";

export async function getDeliveryFeed(
  input: Parameters<typeof listDeliveries>[0],
) {
  const page = await listDeliveries(input);
  if (!page.cursorFound)
    throw new AppError(
      400,
      "starting_after delivery was not found in this environment",
    );
  return {
    data: page.rows,
    has_more: page.hasMore,
    next_cursor: page.hasMore ? (page.rows.at(-1)?.id ?? null) : null,
  };
}

export async function getDelivery(environmentId: string, id: string) {
  const row = await findDelivery(environmentId, id);
  if (!row) throw new AppError(404, "Delivery not found");
  const attempts = await listAttempts(environmentId, id);
  return { ...row, attempts: attempts ?? [] };
}

export async function getDeliveryAttempts(environmentId: string, id: string) {
  const rows = await listAttempts(environmentId, id);
  if (!rows) throw new AppError(404, "Delivery not found");
  return rows;
}

export async function replayDelivery(input: {
  environmentId: string;
  deliveryId: string;
  userId: string;
  reason?: string;
}) {
  return db.transaction(async (tx) => {
    const [original] = await tx
      .select({
        id: deliveries.id,
        eventId: deliveries.eventId,
        destinationId: deliveries.destinationId,
        status: deliveries.status,
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.id, input.deliveryId),
          eq(deliveries.environmentId, input.environmentId),
        ),
      )
      .limit(1);
    if (!original) throw new AppError(404, "Delivery not found");
    const [created] = await tx
      .insert(deliveries)
      .values({
        environmentId: input.environmentId,
        eventId: original.eventId,
        destinationId: original.destinationId,
        replayOfDeliveryId: original.id,
      })
      .returning({ id: deliveries.id });
    if (!created) throw new AppError(500, "Could not queue delivery replay");
    await tx.insert(outboxEvents).values({
      environmentId: input.environmentId,
      eventId: original.eventId,
      deliveryId: created.id,
      messageType: "delivery.replay.queued",
      payload: { eventId: original.eventId, deliveryId: created.id },
    });
    await tx.insert(deliveryReplays).values({
      originalDeliveryId: original.id,
      newDeliveryId: created.id,
      requestedByUserId: input.userId,
      reason: input.reason ?? null,
    });
    return {
      delivery_id: original.id,
      replay_delivery_id: created.id,
      status: "queued",
    };
  });
}

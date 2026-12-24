import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError";
import { handlerFunc } from "../../utils/asyncHandler";
import { getActiveEnvironmentContext } from "../environment/environment.service";
import {
  getDelivery,
  getDeliveryAttempts,
  getDeliveryFeed,
  replayDelivery,
} from "./deliveries.service";
import z from "zod";
import { idSchema, statusEnum } from "./deliveries.schema";
import { listFilterSchema } from "../../utils/filter";

async function context(req: Request) {
  const userId = req.user?.sub;
  if (!userId) throw new AppError(401, "Unauthorized");
  return getActiveEnvironmentContext(userId);
}

export const listDeliveriesHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const filter = listFilterSchema
      .extend({
        status: statusEnum.optional(),
      })
      .safeParse(req.query);
    if (!filter.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid delivery filters" });
    const { environmentId } = await context(req);
    const query = filter.data;
    const data = await getDeliveryFeed({
      environmentId,
      limit: query.limit,
      ...(query.starting_after ? { startingAfter: query.starting_after } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.event_type ? { eventType: query.event_type } : {}),
      ...(query.destination_id ? { destinationId: query.destination_id } : {}),
      ...(query.created_after ? { createdAfter: query.created_after } : {}),
      ...(query.created_before ? { createdBefore: query.created_before } : {}),
    });
    return res.json({ success: true, ...data });
  },
);

export const getDeliveryHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = idSchema.safeParse(req.params.deliveryId);
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid delivery id" });
    const { environmentId } = await context(req);
    return res.json({
      success: true,
      data: await getDelivery(environmentId, id.data),
    });
  },
);

export const listAttemptsHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = idSchema.safeParse(req.params.deliveryId);
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid delivery id" });
    const { environmentId } = await context(req);
    return res.json({
      success: true,
      data: await getDeliveryAttempts(environmentId, id.data),
    });
  },
);

export const replayDeliveryHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = idSchema.safeParse(req.params.deliveryId);
    const body = z
      .object({ reason: z.string().trim().max(500).optional() })
      .strict()
      .safeParse(req.body);
    if (!id.success || !body.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid replay details" });
    const { userId, environmentId, role } = await context(req);
    if (!["owner", "admin", "developer"].includes(role))
      return res.status(403).json({
        success: false,
        message: "Workspace operational access required",
      });
    const data = await replayDelivery({
      environmentId,
      deliveryId: id.data,
      userId,
      ...(body.data.reason ? { reason: body.data.reason } : {}),
    });
    return res.status(202).json({ success: true, data });
  },
);

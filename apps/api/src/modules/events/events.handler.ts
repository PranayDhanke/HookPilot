import type { Request, Response } from "express";
import { z } from "zod";
import { handlerFunc } from "../../utils/asyncHandler";
import {
  requireActiveEnvironment,
  requireEnvironmentRole,
} from "../environment/environment.service";
import { updateEventSchema } from "./events.schema";
import {
  getDestinationSubscriptions,
  getEventDetail,
  getEventFeed,
  getEventTypes,
  deleteEvent,
  setDestinationSubscriptions,
  updateEvent,
} from "./events.service";
import { listFilterSchema } from "../../utils/filter";

const idSchema = z.string().uuid();

export const listEventsHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    const filter = listFilterSchema.safeParse(req.query);
    if (!filter.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid event filters" });
    const { data: query } = filter;
    const data = await getEventFeed({
      environmentId: await requireActiveEnvironment(userId),
      limit: query.limit,
      ...(query.starting_after ? { startingAfter: query.starting_after } : {}),
      ...(query.event_type ? { eventType: query.event_type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.destination_id ? { destinationId: query.destination_id } : {}),
      ...(query.created_after ? { createdAfter: query.created_after } : {}),
      ...(query.created_before ? { createdBefore: query.created_before } : {}),
    });
    return res.json({ success: true, ...data });
  },
);

export const eventDetailHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    const id = idSchema.safeParse(req.params.eventId);
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid event id" });
    return res.json({
      success: true,
      data: await getEventDetail(
        await requireActiveEnvironment(userId),
        id.data,
      ),
    });
  },
);

export const updateEventHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    const id = idSchema.safeParse(req.params.eventId);
    const body = updateEventSchema.safeParse(req.body);
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!id.success || !body.success)
      return res.status(400).json({
        success: false,
        message: "Invalid event details",
        ...(body.success ? {} : { errors: body.error.flatten().fieldErrors }),
      });
    const environmentId = await requireEnvironmentRole(
      userId,
      ["owner", "admin", "developer"],
      "Workspace operational access required",
    );
    const data = await updateEvent(environmentId, id.data, {
      ...(body.data.payload !== undefined
        ? { payload: body.data.payload }
        : {}),
      ...(body.data.occurred_at !== undefined
        ? { occurredAt: body.data.occurred_at }
        : {}),
    });
    return res.json({ success: true, data });
  },
);

export const deleteEventHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    const id = idSchema.safeParse(req.params.eventId);
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid event id" });
    const environmentId = await requireEnvironmentRole(
      userId,
      ["owner", "admin", "developer"],
      "Workspace operational access required",
    );
    return res.json({
      success: true,
      data: await deleteEvent(environmentId, id.data),
    });
  },
);

export const eventTypesHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    return res.json({
      success: true,
      data: await getEventTypes(await requireActiveEnvironment(userId)),
    });
  },
);

export const getSubscriptionsHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    const id = idSchema.safeParse(req.params.destinationId);
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination id" });
    return res.json({
      success: true,
      data: {
        event_types: await getDestinationSubscriptions(
          await requireActiveEnvironment(userId),
          id.data,
        ),
      },
    });
  },
);

export const replaceSubscriptionsHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    const id = idSchema.safeParse(req.params.destinationId);
    const body = z
      .object({
        event_types: z
          .array(
            z
              .string()
              .trim()
              .min(1)
              .max(200)
              .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/),
          )
          .max(200)
          .refine((items) => new Set(items).size === items.length),
      })
      .strict()
      .safeParse(req.body);
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!id.success || !body.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid subscription details" });
    const environmentId = await requireEnvironmentRole(
      userId,
      ["owner", "admin"],
      "Workspace admin access required",
    );
    const data = await setDestinationSubscriptions(
      environmentId,
      id.data,
      body.data.event_types,
    );
    return res.json({ success: true, data: { event_types: data } });
  },
);

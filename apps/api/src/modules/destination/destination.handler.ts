import type { Request, Response } from "express";
import { z } from "zod";
import { handlerFunc } from "../../utils/asyncHandler";
import {
  createDestinationSchema,
  idSchema,
  updateDestinationSchema,
} from "./destination.schema";
import {
  createDestination,
  deleteDestination,
  editDestination,
  getDestination,
  getDestinations,
  testDestination,
} from "./destination.service";

//handler to list the destinations
export const listDestinationsHandler = handlerFunc(
  async (req: Request, res: Response) => {
    //authenticate the user
    if (!req.user?.sub)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    const query = z
      .object({
        limit: z.coerce.number().int().min(1).max(100).default(50),
        starting_after: z.string().uuid().optional(),
      })
      .safeParse(req.query);
      
    if (!query.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination filters" });

    return res.json({
      success: true,
      ...(await getDestinations(req.user.sub, {
        limit: query.data.limit,
        ...(query.data.starting_after
          ? { startingAfter: query.data.starting_after }
          : {}),
      })),
    });
  },
);

//handler to get the destination details
export const getDestinationHandler = handlerFunc(
  async (req: Request, res: Response) => {
    //authenticate the user
    if (!req.user?.sub)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    //parse the req for id
    const id = idSchema.safeParse(req.params.destinationId);
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination id" });

    //return the result
    return res.json({
      success: true,
      data: await getDestination(req.user.sub, id.data),
    });
  },
);

//handler to create the destication
export const createDestinationHandler = handlerFunc(
  async (req: Request, res: Response) => {
    //authenticate the user
    if (!req.user?.sub)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    //parse the creation data
    const parsed = createDestinationSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination details" });

    //return the result
    return res.status(201).json({
      success: true,
      data: await createDestination(req.user.sub, parsed.data),
    });
  },
);

//handler to update the destination
export const updateDestinationHandler = handlerFunc(
  async (req: Request, res: Response) => {
    //authenticate the user
    if (!req.user?.sub)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    //parse the id
    const id = idSchema.safeParse(req.params.destinationId);
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination id" });

    //parse the update data
    const parsed = updateDestinationSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination details" });

    //return the result
    return res.json({
      success: true,
      data: await editDestination(req.user.sub, id.data, parsed.data),
    });
  },
);

//handler to delete the destination
export const deleteDestinationHandler = handlerFunc(
  async (req: Request, res: Response) => {
    //authenticate the user
    if (!req.user?.sub)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    //parse the id
    const id = idSchema.safeParse(req.params.destinationId);
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination id" });

    //return the result
    return res.json({
      success: true,
      data: await deleteDestination(req.user.sub, id.data),
    });
  },
);

//handler to test the destination
export const testDestinationHandler = handlerFunc(
  async (req: Request, res: Response) => {
    //authenticate user
    if (!req.user?.sub)
      return res.status(401).json({ success: false, message: "Unauthorized" });

    //parse id
    const id = idSchema.safeParse(req.params.destinationId);
    if (!id.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid destination id" });

    //return the result
    return res.status(202).json({
      success: true,
      data: await testDestination(req.user.sub, id.data),
    });
  },
);

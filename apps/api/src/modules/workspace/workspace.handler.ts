import type { Request, Response } from "express";
import { z } from "zod";
import { handlerFunc } from "../../utils/asyncHandler";
import { listWorkspaces } from "./workspace.repository";
import {
  createWorkspaceSchema,
  selectWorkspaceSchema,
  updateWorkspaceSchema,
} from "./workspace.schema";
import {
  createWorkspace,
  getWorkspace,
  renameWorkspace,
  selectWorkspace,
} from "./workspace.service";

const idSchema = z.string().uuid();
const userId = (req: Request) => req.user?.sub;

export const listWorkspacesHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = userId(req);
    if (!id)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    return res.json({ success: true, data: await listWorkspaces(id) });
  },
);
export const selectWorkspaceHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = userId(req);
    const parsed = selectWorkspaceSchema.safeParse(req.body);
    if (!id)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!parsed.success)
      return res
        .status(400)
        .json({ success: false, message: "A valid workspaceId is required" });
    return res.json({
      success: true,
      data: await selectWorkspace(id, parsed.data.workspaceId),
    });
  },
);

export const createWorkspaceHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = userId(req);
    if (!id)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    const parsed = createWorkspaceSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid workspace details" });
    return res.status(201).json({
      success: true,
      data: await createWorkspace(id, parsed.data.name),
    });
  },
);

export const getWorkspaceHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = userId(req);
    const workspaceId = idSchema.safeParse(req.params.workspaceId);
    if (!id)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!workspaceId.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid workspace id" });
    return res.json({
      success: true,
      data: await getWorkspace(id, workspaceId.data),
    });
  },
);

export const updateWorkspaceHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const id = userId(req);
    const workspaceId = idSchema.safeParse(req.params.workspaceId);
    if (!id)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    if (!workspaceId.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid workspace id" });
    const parsed = updateWorkspaceSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ success: false, message: "Invalid workspace details" });
    return res.json({
      success: true,
      data: await renameWorkspace(id, workspaceId.data, parsed.data.name),
    });
  },
);

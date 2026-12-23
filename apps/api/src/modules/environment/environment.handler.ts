import type { Request, Response } from "express";
import { z } from "zod";
import { handlerFunc } from "../../utils/asyncHandler";
import { getActiveWorkspaceEnvironments, selectEnvironment } from "./environment.service";

const schema = z.object({ environmentId: z.string().uuid() });

export const selectEnvironmentHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "A valid environmentId is required",
      });
    }
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const activeEnvironment = await selectEnvironment(userId, parsed.data.environmentId);
    return res.status(200).json({
      success: true,
      data: { activeEnvironment },
    });
  },
);

export const listEnvironmentsHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });
    return res.json({ success: true, data: await getActiveWorkspaceEnvironments(userId) });
  },
);

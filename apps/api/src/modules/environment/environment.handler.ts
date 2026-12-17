import type { Request, Response } from "express";
import { z } from "zod";
import { handlerFunc } from "../../utils/asyncHandler";
import { setActiveEnvironment } from "../../services/redis/account";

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
    const account = await setActiveEnvironment(userId, parsed.data.environmentId);
    if (!account) {
      return res.status(404).json({
        success: false,
        message: "Environment not found for this user",
      });
    }
    return res.status(200).json({
      success: true,
      data: { activeEnvironment: account.activeEnvironment },
    });
  },
);

import type { Request, Response } from "express";
import { z } from "zod";
import { handlerFunc } from "../../../utils/asyncHandler";
import { createKeySchema } from "./api-key.schema";
import {
  createApiKey,
  listApiKeys,
  revokeApiKey,
} from "./api-key.service";

const idSchema = z.string().uuid();

// Handlers validate HTTP input and pass authenticated context to the service layer.
export const createApiKeyHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const parsed = createKeySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid API key details",
      });
    }
    const userId = req.user?.sub;
    const environmentId = req.activeEnvironment?.id;
    if (!userId || !environmentId) {
      return res.status(400).json({
        success: false,
        message: "Select an environment first",
      });
    }
    const data = await createApiKey({
      userId,
      environmentId,
      name: parsed.data.name,
    });
    return res.status(201).json({ success: true, data });
  },
);

export const listApiKeysHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    const environmentId = req.activeEnvironment?.id;
    if (!userId || !environmentId) {
      return res.status(400).json({
        success: false,
        message: "Select an environment first",
      });
    }
    const data = await listApiKeys({ userId, environmentId });
    return res.status(200).json({ success: true, data });
  },
);

export const revokeApiKeyHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const keyId = idSchema.safeParse(req.params.keyId);
    if (!keyId.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid API key id",
      });
    }
    const userId = req.user?.sub;
    const environmentId = req.activeEnvironment?.id;
    if (!userId || !environmentId) {
      return res.status(400).json({
        success: false,
        message: "Select an environment first",
      });
    }
    const data = await revokeApiKey({ userId, environmentId, keyId: keyId.data });
    return res.status(200).json({ success: true, data });
  },
);

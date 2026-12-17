import type { NextFunction, Request, Response } from "express";
import { authenticateApiKey } from "../modules/auth/api-key/api-key.service";

declare global {
  namespace Express {
    interface Request {
      apiKey?: { id: string; environmentId: string; workspaceId: string };
    }
  }
}

export const requireApiKey = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  // Support a dedicated key header or standard bearer auth for API clients.
  const headerKey = req.headers["x-api-key"];
  const authHeader = req.headers.authorization;
  const bearerKey = authHeader?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const rawKey = (
    typeof headerKey === "string" ? headerKey : bearerKey
  )?.trim();
  if (!rawKey || !/^hp_(?:test|live)_[A-Za-z0-9_-]+$/.test(rawKey)) {
    return res
      .status(401)
      .json({ success: false, message: "Missing or invalid API key" });
  }
  const key = await authenticateApiKey(rawKey);
  if (!key) {
    return res.status(401).json({ success: false, message: "Invalid API key" });
  }
  // Downstream handlers use this verified scope instead of client-supplied environment data.
  req.apiKey = key;
  next();
};

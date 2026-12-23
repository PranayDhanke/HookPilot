import type { NextFunction, Request, Response } from "express";
import { authenticateApiKey } from "../modules/auth/api-key/api-key.service";

//for the env id user id and workspace id for the current user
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
  //get auth header from the req
  const authHeader = req.headers.authorization;

  //validate the key had the bearer or not
  const bearerKey = authHeader?.match(/^Bearer\s+(\S+)$/i)?.[1];

  //get the raw key
  const rawKey = bearerKey?.trim();

  //validate the raw key for our api
  if (!rawKey || !/^hp_(?:test|live)_[A-Za-z0-9_-]+$/.test(rawKey)) {
    return res
      .status(401)
      .json({ success: false, message: "Missing or invalid API key" });
  }

  //validate the key
  const key = await authenticateApiKey(rawKey);
  if (!key) {
    return res.status(401).json({ success: false, message: "Invalid API key" });
  }
  // Downstream handlers use this verified scope instead of client-supplied environment data.
  req.apiKey = key;
  next();
};

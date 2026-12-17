import { NextFunction, Request, Response } from "express";
import { verifyJWT, type TokenPayload } from "../lib/jwt";
import { getOrAddAccount } from "../services/redis/account";

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
      activeEnvironment?: { id: string; name: string } | null;
    }
  }
}

//creating the auth middlware to verify the clerk user and set the user id to the request
export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  //check the request header for the auth header
  const authHeader = req.headers.authorization;

  //check the header
  const match = authHeader?.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return res.status(401).json({
      message: "Missing or invalid authorization header",
    });
  }

  try {
    //get the token from header
    const token = match[1];
    if (!token)
      return res
        .status(401)
        .json({ success: false, message: "Missing bearer token" });

    //verify the jwt
    const payload = verifyJWT(token);
    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid or expired token" });
    }

    //save user to req
    req.user = payload;
    const account = await getOrAddAccount(payload.sub);
    if (!account) {
      return res.status(401).json({ success: false, message: "Account not found" });
    }
    req.activeEnvironment = account.activeEnvironment ?? null;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};

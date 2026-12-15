import { NextFunction, Request, Response } from "express";
import { signJWT, verifyJWT, type TokenPayload } from "../lib/jwt";

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

//creating the auth middlware to verify the clerk user and set the user id to the request
export const requireAuth = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  //check the request header for the auth header
  const authHeader = req.headers.authorization;

  //check the header
  if (!authHeader?.startsWith("Bearer")) {
    return res.status(401).json({
      message: "Missing or invalid authorization header",
    });
  }

  //get the token from header
  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      message: "failed to get the token from header",
    });
  }

  try {
    req.user = verifyJWT(token);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
};

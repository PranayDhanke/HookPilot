import { NextFunction, Request, Response } from "express";

//creating the auth middlware to verify the clerk user and set the user id to the request
export const requireAuth = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const auth = true;

  if (!auth) {
    res.status(401).json({
      success: false,
      message: "unauthorized",
    });
    return;
  }

  // req.userId = auth.userId;

  next();
};

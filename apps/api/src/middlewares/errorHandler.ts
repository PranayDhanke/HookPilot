import { NextFunction, Request, Response } from "express";

import { logger } from "../lib/logger";
import { AppError } from "../utils/AppError";
import { getDatabaseError } from "../utils/databaseError";

//creating a middleware to handle errors
export const errorHandler = (
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const dbInfo = getDatabaseError(error);

  if (dbInfo) {
    // PostgreSQL/Drizzle messages can contain the full SQL and bound values.
    logger.error(
      {
        databaseCode: dbInfo.code,
        databaseConstraint: dbInfo.constraint,
        path: req.originalUrl,
        method: req.method,
        message: dbInfo.cause,
      },
      "Database request failed",
    );
  }

  // Never expose PostgreSQL/driver details. Known application errors (such as
  // duplicate email) are translated before reaching this middleware.
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      code: error.code,
      message: error.message,
    });
  }

  if (!dbInfo) {
    logger.error(
      { errorName: error.name, path: req.originalUrl, method: req.method },
      "Request failed",
    );
  }

  return res.status(500).json({
    success: false,
    code: "INTERNAL_SERVER_ERROR",
    message: "Internal server error",
  });
};

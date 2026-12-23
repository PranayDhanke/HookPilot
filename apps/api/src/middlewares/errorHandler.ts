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
  if ("type" in error && error.type === "entity.too.large") {
    return res.status(413).json({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body exceeds the 10 MB limit.",
        request_id: res.locals.requestId,
      },
    });
  }
  if ("type" in error && error.type === "entity.parse.failed") {
    return res
      .status(400)
      .json({
        error: {
          code: "INVALID_JSON",
          message: "Request body contains invalid JSON.",
          request_id: res.locals.requestId,
        },
      });
  }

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
      error: {
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
        request_id: res.locals.requestId,
      },
    });
  }

  if (!dbInfo) {
    logger.error(
      { errorName: error.name, path: req.originalUrl, method: req.method },
      "Request failed",
    );
  }

  return res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal server error",
      request_id: res.locals.requestId,
    },
  });
};

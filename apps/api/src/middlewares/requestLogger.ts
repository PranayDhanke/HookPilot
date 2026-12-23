import { NextFunction, Request, Response } from "express";
import { logger } from "../lib/logger";

//creating the logger middleware to log the incoming http request
export const requestLogger = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  //taking the current time and date
  const start = Date.now();

  //adding event on request complete
  res.on("finish", () => {
    //calculate the total time required to complete the request
    const duration = Date.now() - start;
    const requestId = res.locals.requestId;

    //logging the request details 
    if (res.statusCode >= 500) {
      logger.error(
        { requestId, method: req.method, path: req.path, statusCode: res.statusCode, durationMs: duration },
        "HTTP request failed",
      );
    } else if (res.statusCode >= 400) {
      logger.warn(
        { requestId, method: req.method, path: req.path, statusCode: res.statusCode, durationMs: duration },
        "HTTP client error",
      );
    } else {
      logger.info(
        { requestId, method: req.method, path: req.path, statusCode: res.statusCode, durationMs: duration },
        "HTTP request completed",
      );
    }
  });

  //calling the next function for the further execution
  next();
};

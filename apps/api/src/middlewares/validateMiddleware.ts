import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";
import { ZodError, ZodSchema } from "zod";
import { logger } from "../lib/logger";

//creating a middleware for the validation purpose
export const validate =
  (schema: ZodSchema) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = await req.body;
      logger.debug({ body }, "Validating request body");

      schema.parse(body);

      next();
    } catch (err) {
      if (err instanceof ZodError) {
        throw new AppError(400, `validation error ${err} `);
      }

      next(err);
    }
  };

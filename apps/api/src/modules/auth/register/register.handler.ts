import type { Request, Response } from "express";
import { handlerFunc } from "../../../utils/asyncHandler";
import { register } from "./register.service";
import { registerSchema } from "./register.schema";

export const registerHandler = handlerFunc(async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid registration details",
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const data = await register(parsed.data);
  return res.status(201).json({ success: true, data });
});

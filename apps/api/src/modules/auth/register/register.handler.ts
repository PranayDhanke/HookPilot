import type { Request, Response } from "express";
import { handlerFunc } from "../../../utils/asyncHandler";
import { register } from "./register.service";
import { registerSchema } from "./register.schema";

//handler function to register a new user
export const registerHandler = handlerFunc(
  async (req: Request, res: Response) => {
    //validate the req body with the required registration detail
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    //get a user data and return the user
    const data = await register(parsed.data);
    return res.status(201).json({ success: true, data });
  },
);

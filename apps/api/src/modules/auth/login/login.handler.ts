import type { Request, Response } from "express";
import { handlerFunc } from "../../../utils/asyncHandler";
import { login } from "./login.service";
import { loginSchema } from "./login.schema";

export const loginHandler = handlerFunc(async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid email or password" });
  }

  const data = await login(parsed.data);
  if (!data) return res.status(401).json({ success: false, message: "Invalid email or password" });
  return res.status(200).json({ success: true, data });
});

import { Router } from "express";
import { loginHandler } from "../modules/auth/login/login.handler";
import { registerHandler } from "../modules/auth/register/register.handler";

const authRouter = Router();

// Authentication endpoints are wired here; each handler delegates to its module service.
authRouter.post("/register", registerHandler);
authRouter.post("/login", loginHandler);

export default authRouter;

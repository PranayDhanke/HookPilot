import { Router } from "express";
import healthRouter from "./healthHandler";
import authRouter from "./auth.routes";
import { limiter } from "../lib/limiter";
import envRouter from "./environment.route";
import apiKeyRouter from "./api-key.route";

const router: Router = Router();

//addding the limiter
if (process.env.NODE_ENV !== "load-test") {
  router.use(limiter);
}

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/environment", envRouter);
router.use("/api-keys", apiKeyRouter);

export default router;

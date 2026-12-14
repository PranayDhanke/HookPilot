import { Router } from "express";
import healthRouter from "./healthHandler";
import { limiter } from "../lib/limiter";

const router: Router = Router();

//addding the limiter
if (process.env.NODE_ENV !== "load-test") {
  router.use(limiter);
}

router.use("/health", healthRouter);

export default router;

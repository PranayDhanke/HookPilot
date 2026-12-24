import { Router } from "express";
import healthRouter from "./healthHandler";
import authRouter from "./auth.routes";
import { limiter } from "../lib/limiter";
import envRouter from "./environment.route";
import apiKeyRouter from "./api-key.route";
import workspaceRouter from "./workspace.route";
import destinationRouter from "./destination.route";
import eventsRouter from "./events.route";
import deliveriesRouter from "./deliveries.route";
import eventTypesRouter from "./event-types.route";

const router: Router = Router();

//addding the limiter
if (process.env.NODE_ENV !== "load-test") {
  router.use(limiter);
}

router.use("/health", healthRouter);
router.use("/auth", authRouter);
router.use("/environment", envRouter);
router.use("/api-keys", apiKeyRouter);
router.use("/workspaces", workspaceRouter);
router.use("/destinations", destinationRouter);
router.use("/events", eventsRouter);
router.use("/deliveries", deliveriesRouter);
router.use("/event-types", eventTypesRouter);

export default router;

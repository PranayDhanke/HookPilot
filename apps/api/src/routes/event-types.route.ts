import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware";
import { eventTypesHandler } from "../modules/events/events.handler";

const router = Router();

router.get("/", requireAuth, eventTypesHandler);

export default router;

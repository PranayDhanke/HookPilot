import { Router } from "express";
import { requireApiKey } from "../middlewares/apiKeyMiddleware";
import { requireAuth } from "../middlewares/authMiddleware";
import {
  deleteEventHandler,
  eventDetailHandler,
  eventTypesHandler,
  listEventsHandler,
  publishDashboardEventHandler,
  publishEventHandler,
  updateEventHandler,
} from "../modules/events/events.handler";

const router = Router();

router.post("/", requireApiKey, publishEventHandler);
router.post("/dashboard", requireAuth, publishDashboardEventHandler);
router.get("/", requireAuth, listEventsHandler);
router.get("/types", requireAuth, eventTypesHandler);
router.get("/:eventId", requireAuth, eventDetailHandler);
router.patch("/:eventId", requireAuth, updateEventHandler);
router.delete("/:eventId", requireAuth, deleteEventHandler);

export default router;

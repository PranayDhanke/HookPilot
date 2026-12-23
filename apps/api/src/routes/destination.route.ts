import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware";
import {
  createDestinationHandler,
  deleteDestinationHandler,
  getDestinationHandler,
  listDestinationsHandler,
  testDestinationHandler,
  updateDestinationHandler,
} from "../modules/destination/destination.handler";
import {
  getSubscriptionsHandler,
  replaceSubscriptionsHandler,
} from "../modules/events/events.handler";

const router = Router();

router.use(requireAuth);

router.get("/", listDestinationsHandler);
router.post("/", createDestinationHandler);
router.post("/:destinationId/test", testDestinationHandler);
router.get("/:destinationId/subscriptions", getSubscriptionsHandler);
router.put("/:destinationId/subscriptions", replaceSubscriptionsHandler);
router.get("/:destinationId", getDestinationHandler);
router.patch("/:destinationId", updateDestinationHandler);
router.delete("/:destinationId", deleteDestinationHandler);

export default router;

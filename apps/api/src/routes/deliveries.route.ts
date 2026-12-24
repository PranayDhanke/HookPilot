import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware";
import {
  getDeliveryHandler,
  listAttemptsHandler,
  listDeliveriesHandler,
  replayDeliveryHandler,
} from "../modules/deliveries/deliveries.handler";

const router = Router();

router.use(requireAuth);

router.get("/", listDeliveriesHandler);
router.get("/:deliveryId/attempts", listAttemptsHandler);
router.get("/:deliveryId", getDeliveryHandler);
router.post("/:deliveryId/replay", replayDeliveryHandler);

export default router;

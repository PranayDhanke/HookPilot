import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware";
import {
  listEnvironmentsHandler,
  selectEnvironmentHandler,
} from "../modules/environment/environment.handler";

const router = Router();

router.use(requireAuth);

router.get("/", listEnvironmentsHandler);
router.put("/change", selectEnvironmentHandler);

export default router;

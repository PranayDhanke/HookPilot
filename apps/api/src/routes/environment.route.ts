import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware";
import { selectEnvironmentHandler } from "../modules/environment/environment.handler";

const envRouter = Router();

envRouter.put("/change", requireAuth, selectEnvironmentHandler);

export default envRouter;

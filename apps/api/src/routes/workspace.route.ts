import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware";
import { listEnvironmentsHandler } from "../modules/environment/environment.handler";
import {
  createWorkspaceHandler,
  getWorkspaceHandler,
  listWorkspacesHandler,
  selectWorkspaceHandler,
  updateWorkspaceHandler,
} from "../modules/workspace/workspace.handler";

const router = Router();

router.use(requireAuth);

router.get("/", listWorkspacesHandler);
router.post("/", createWorkspaceHandler);
router.get("/environments", listEnvironmentsHandler);
router.put("/active", selectWorkspaceHandler);
router.get("/:workspaceId", getWorkspaceHandler);
router.patch("/:workspaceId", updateWorkspaceHandler);

export default router;

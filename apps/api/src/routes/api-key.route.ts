import { Router } from "express";
import { requireAuth } from "../middlewares/authMiddleware";
import {
  createApiKeyHandler,
  listApiKeysHandler,
  revokeApiKeyHandler,
} from "../modules/auth/api-key/api-key.handler";

const apiKeyRouter = Router();
// Dashboard key-management endpoints require a signed-in workspace admin or owner.
apiKeyRouter.use(requireAuth);
apiKeyRouter.get("/", listApiKeysHandler);
apiKeyRouter.post("/", createApiKeyHandler);
apiKeyRouter.post("/:keyId/revoke", revokeApiKeyHandler);

export default apiKeyRouter;

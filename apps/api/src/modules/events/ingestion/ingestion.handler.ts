import type { Request, Response } from "express";
import { handlerFunc } from "../../../utils/asyncHandler";
import { requireEnvironmentRole } from "../../environment/environment.service";
import { publishEventSchema } from "./ingestion.schema";
import { publishEvent } from "./ingestion.service";

// Producer-facing endpoint accepts only the verified API-key scope.
export const publishEventHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const parsed = publishEventSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        success: false,
        message: "Invalid event payload",
        errors: parsed.error.flatten().fieldErrors,
      });
    const idempotencyKey = req.get("Idempotency-Key")?.trim();
    if (
      idempotencyKey &&
      (idempotencyKey.length > 255 || /[\r\n]/.test(idempotencyKey))
    )
      return res
        .status(400)
        .json({ success: false, message: "Invalid Idempotency-Key" });

    const data = await publishEvent({
      environmentId: req.apiKey!.environmentId,
      eventType: parsed.data.event_type,
      payload: parsed.data.payload,
      ...(parsed.data.occurred_at
        ? { occurredAt: parsed.data.occurred_at }
        : {}),
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });
    return res.status(data.duplicate ? 200 : 202).json({ success: true, data });
  },
);

// Dashboard publishing uses the signed-in user's active environment.
export const publishDashboardEventHandler = handlerFunc(
  async (req: Request, res: Response) => {
    const userId = req.user?.sub;
    if (!userId)
      return res.status(401).json({ success: false, message: "Unauthorized" });
    const parsed = publishEventSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        success: false,
        message: "Invalid event payload",
        errors: parsed.error.flatten().fieldErrors,
      });
    const environmentId = await requireEnvironmentRole(
      userId,
      ["owner", "admin", "developer"],
      "Workspace operational access required",
    );
    const data = await publishEvent({
      environmentId,
      eventType: parsed.data.event_type,
      payload: parsed.data.payload,
      ...(parsed.data.occurred_at
        ? { occurredAt: parsed.data.occurred_at }
        : {}),
    });
    return res.status(202).json({ success: true, data });
  },
);

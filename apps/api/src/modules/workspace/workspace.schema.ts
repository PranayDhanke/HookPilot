import { z } from "zod";

export const createWorkspaceSchema = z
  .object({ name: z.string().trim().min(1).max(100) })
  .strict();

export const updateWorkspaceSchema = createWorkspaceSchema;

export const selectWorkspaceSchema = z
  .object({ workspaceId: z.string().uuid() })
  .strict();

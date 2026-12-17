import z from "zod";

//schema to create api key
export const createKeySchema = z.object({
  name: z.string().trim().min(1).max(100),
  // Environment is taken from the authenticated request context.
}).strict();

//api key schema
export const apiKeyRecordSchema = z.object({
  environment_id: z.string().uuid(),
  name: z.string().min(1),
  prefix: z.string().min(8).max(24), // e.g., "sk_live_9f8a7b6c"
  secret_hash: z.string().length(64), // SHA-256 hex string is always 64 chars
});

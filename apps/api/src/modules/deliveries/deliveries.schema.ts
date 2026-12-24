import z from "zod";

export const idSchema = z.uuid();

export const statusEnum = z.enum([
  "queued",
  "processing",
  "retry_scheduled",
  "delivered",
  "permanently_failed",
  "cancelled",
]);

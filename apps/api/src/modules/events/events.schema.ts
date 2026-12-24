import { z } from "zod";

export const updateEventSchema = z
  .object({
    payload: z.record(z.string(), z.unknown()).optional(),
    occurred_at: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .refine(
    (value) => value.payload !== undefined || value.occurred_at !== undefined,
  );

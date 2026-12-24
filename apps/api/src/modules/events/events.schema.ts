import { z } from "zod";

export const publishEventSchema = z
  .object({
    event_type: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/),
    payload: z.record(z.string(), z.unknown()),
    occurred_at: z.iso.datetime({ offset: true }).optional(),
  })
  .strict();

export const updateEventSchema = z
  .object({
    payload: z.record(z.string(), z.unknown()).optional(),
    occurred_at: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict()
  .refine(
    (value) => value.payload !== undefined || value.occurred_at !== undefined,
  );

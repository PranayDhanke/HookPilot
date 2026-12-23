import { z } from "zod";

export const idSchema = z.uuid();

const destinationFields = {
  name: z.string().trim().min(1).max(100),
  url: z.url().max(2048),
  description: z.string().trim().max(500).nullable().optional(),
};

export const createDestinationSchema = z
  .object({
    ...destinationFields,
    event_types: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(200)
          .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/),
      )
      .max(200)
      .default([])
      .refine((items) => new Set(items).size === items.length),
  })
  .strict();

export const updateDestinationSchema = z
  .object({
    name: destinationFields.name.optional(),
    url: destinationFields.url.optional(),
    description: destinationFields.description,
    status: z.enum(["active", "disabled"]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

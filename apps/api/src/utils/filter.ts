import z from "zod";

//filter 
export const listFilterSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  starting_after: z.string().uuid().optional(),
  status: z.string().optional(),
  event_type: z.string().optional(),
  destination_id: z.string().uuid().optional(),
  created_after: z.iso.datetime({ offset: true }).optional(),
  created_before: z.iso.datetime({ offset: true }).optional(),
});

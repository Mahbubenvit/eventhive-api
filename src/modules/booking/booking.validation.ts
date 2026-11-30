import { z } from "zod";

export const createBookingSchema = z.object({
  event_id: z
    .number({ error: "event_id is required and must be a number" })
    .int("event_id must be an integer")
    .positive("event_id must be a positive integer")
    .max(2_147_483_647, "event_id is out of range"),
  tickets_booked: z
    .number({ error: "tickets_booked is required and must be a number" })
    .int("tickets_booked must be an integer")
    .min(1, "Must be at least 1")
    .max(1_000_000, "tickets_booked is too large"),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

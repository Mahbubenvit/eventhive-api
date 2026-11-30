import { z } from "zod";

const nonEmptyText = (field: string, max: number) =>
  z
    .string({ error: `${field} is required and must be a string` })
    .trim()
    .min(1, `${field} cannot be empty`)
    .max(max, `${field} must be at most ${max} characters`);

const dateField = z
  .string({ error: "date is required and must be an ISO date string" })
  .trim()
  .refine((v) => v.length > 0 && !Number.isNaN(Date.parse(v)), "date must be a valid date")
  .transform((v) => new Date(v));

const totalSeatsField = z
  .number({ error: "total_seats is required and must be a number" })
  .int("total_seats must be an integer")
  .positive("total_seats must be greater than 0")
  .max(1_000_000, "total_seats is too large");

const priceField = z
  .number({ error: "price is required and must be a number" })
  .finite("price must be a finite number")
  .nonnegative("price must be 0 or greater")
  .max(99_999_999.99, "price is too large");

const eventFields = {
  title: nonEmptyText("title", 200),
  description: nonEmptyText("description", 5000),
  category: nonEmptyText("category", 50),
  date: dateField,
  location: nonEmptyText("location", 255),
  total_seats: totalSeatsField,
  price: priceField,
};

export const createEventSchema = z.object(eventFields);

export const updateEventSchema = z
  .object(eventFields)
  .partial()
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: "At least one updatable field must be provided",
  });

export const listEventsQuerySchema = z.object({
  search: z.string({ error: "search must be a single string" }).optional(),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;

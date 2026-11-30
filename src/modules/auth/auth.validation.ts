import { z } from "zod";

export const signupSchema = z.object({
  name: z
    .string({ error: "name is required" })
    .trim()
    .min(1, "name is required")
    .max(100, "name must be at most 100 characters"),
  email: z
    .string({ error: "email is required" })
    .trim()
    .max(255, "email must be at most 255 characters")
    .pipe(z.email("email must be a valid email address")),
  password: z
    .string({ error: "password is required" })
    .min(6, "password must be at least 6 characters")
    .max(72, "password must be at most 72 characters"), // bcrypt only uses the first 72 bytes
  role: z
    .enum(["attendee", "organizer"], { error: "role must be either attendee or organizer" })
    .optional()
    .default("attendee"),
});

export const loginSchema = z.object({
  email: z
    .string({ error: "email is required" })
    .trim()
    .pipe(z.email("email must be a valid email address")),
  password: z.string({ error: "password is required" }).min(1, "password is required"),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

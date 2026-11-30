import { z } from "zod";

/** `:id` route params: must be a positive integer like "12" (not "abc", "1.5", "-3"). */
export const idParamSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d*$/, "id must be a positive integer")
    .refine((v) => Number(v) <= 2_147_483_647, "id is out of range"),
});

/** Reads a validated :id param as a number. Call only after validate({ params: idParamSchema }). */
export function getIdParam(params: Record<string, string | string[] | undefined>): number {
  return Number(params.id);
}

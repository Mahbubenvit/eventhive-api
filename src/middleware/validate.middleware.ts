import type { NextFunction, Request, Response } from "express";
import { z, type ZodType } from "zod";
import { AppError, type FieldError } from "../utils/AppError.js";

interface ValidationSchemas {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
}

function toFieldErrors(error: z.ZodError, fallbackField: string): FieldError[] {
  return error.issues.map((issue) => ({
    field: issue.path.length ? issue.path.join(".") : fallbackField,
    message: issue.message,
  }));
}

/**
 * Validates params → query → body with Zod.
 * The parsed (trimmed, stripped of unknown keys) body replaces req.body,
 * so controllers only ever see clean data.
 */
export const validate =
  (schemas: ValidationSchemas) => (req: Request, _res: Response, next: NextFunction) => {
    const errors: FieldError[] = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) errors.push(...toFieldErrors(result.error, "params"));
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) errors.push(...toFieldErrors(result.error, "query"));
    }

    if (schemas.body) {
      // Express 5 leaves req.body undefined when no JSON body was sent
      const result = schemas.body.safeParse(req.body ?? {});
      if (!result.success) errors.push(...toFieldErrors(result.error, "body"));
      else req.body = result.data;
    }

    if (errors.length) {
      return next(AppError.badRequest("Validation Error", errors));
    }
    next();
  };

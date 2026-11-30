import type { NextFunction, Request, Response } from "express";
import { AppError, type FieldError } from "../utils/AppError.js";

interface ErrorBody {
  success: false;
  message: string;
  errors?: FieldError[];
}

/** pg error codes we can translate into meaningful client errors */
function fromPostgresError(err: { code?: string; constraint?: string }): AppError | null {
  switch (err.code) {
    case "23505": // unique_violation
      return AppError.conflict(
        err.constraint?.includes("email") ? "Email is already registered" : "Resource already exists",
      );
    case "23514": // check_violation
      return AppError.badRequest("Request violates a data constraint");
    case "23503": // foreign_key_violation
      return AppError.badRequest("Referenced resource does not exist");
    case "22P02": // invalid_text_representation
    case "22007": // invalid_datetime_format
    case "22008": // datetime_field_overflow
    case "22003": // numeric_value_out_of_range
      return AppError.badRequest("Invalid input value");
    default:
      return null;
  }
}

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction) => {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
};

/**
 * Centralized error handler. Must have 4 parameters so Express recognizes it.
 * In Express 5, rejected promises from async handlers land here automatically.
 */
export const errorHandler = (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  let appError: AppError;

  if (err instanceof AppError) {
    appError = err;
  } else if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: string }).type === "entity.parse.failed"
  ) {
    // Malformed JSON body from express.json()
    appError = AppError.badRequest("Malformed JSON in request body");
  } else if (
    typeof err === "object" &&
    err !== null &&
    "type" in err &&
    (err as { type?: string }).type === "entity.too.large"
  ) {
    appError = new AppError(413, "Request body is too large");
  } else if (typeof err === "object" && err !== null && "code" in err) {
    appError = fromPostgresError(err as { code?: string; constraint?: string }) ?? internal(err);
  } else {
    appError = internal(err);
  }

  const body: ErrorBody = { success: false, message: appError.message };
  if (appError.errors?.length) body.errors = appError.errors;

  res.status(appError.statusCode).json(body);
};

function internal(err: unknown): AppError {
  // Log the real cause server-side; never leak stack traces or SQL to the client
  console.error("Unhandled error:", err);
  return new AppError(500, "Internal Server Error");
}

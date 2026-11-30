export interface FieldError {
  field: string;
  message: string;
}

/**
 * An expected, "operational" error: something the client did wrong or a
 * business rule that blocked the request. The error middleware turns it into
 * a JSON response with the given status code. Anything that is NOT an
 * AppError is treated as a bug and returned as a generic 500.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors?: FieldError[];

  constructor(statusCode: number, message: string, errors?: FieldError[]) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    if (errors) this.errors = errors;
  }

  static badRequest(message: string, errors?: FieldError[]) {
    return new AppError(400, message, errors);
  }
  static unauthorized(message = "Unauthorized") {
    return new AppError(401, message);
  }
  static forbidden(message = "Forbidden") {
    return new AppError(403, message);
  }
  static notFound(message = "Resource not found") {
    return new AppError(404, message);
  }
  static conflict(message: string) {
    return new AppError(409, message);
  }
}

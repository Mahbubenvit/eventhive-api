import type { Response } from "express";

/** Every success response goes through here so the shape never drifts. */
export function sendResponse<T>(res: Response, statusCode: number, message: string, data: T): void {
  res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

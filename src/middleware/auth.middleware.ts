import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "../utils/AppError.js";
import type { AuthUser, UserRole } from "../types/index.js";

/** Accepts both "Bearer <token>" and a bare "<token>". */
function extractToken(header: string | undefined): string | null {
  if (!header) return null;
  const value = header.trim();
  if (!value) return null;

  const [scheme, ...rest] = value.split(/\s+/);
  if (scheme?.toLowerCase() === "bearer") {
    return rest.length === 1 ? (rest[0] ?? null) : null;
  }
  // No scheme: the whole header must be the token (no spaces)
  return rest.length === 0 ? value : null;
}

function isAuthUser(payload: unknown): payload is AuthUser {
  if (typeof payload !== "object" || payload === null) return false;
  const p = payload as Record<string, unknown>;
  return (
    typeof p.id === "number" &&
    Number.isInteger(p.id) &&
    (p.role === "attendee" || p.role === "organizer")
  );
}

/** 401 unless a valid JWT is present. Attaches { id, role } to req.user. */
export const authenticate = (req: Request, _res: Response, next: NextFunction) => {
  const token = extractToken(req.headers.authorization);
  if (!token) {
    return next(AppError.unauthorized("Authentication token is missing or malformed"));
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    if (!isAuthUser(decoded)) {
      return next(AppError.unauthorized("Invalid authentication token"));
    }
    req.user = { id: decoded.id, role: decoded.role };
    next();
  } catch (err) {
    const message =
      err instanceof jwt.TokenExpiredError
        ? "Authentication token has expired"
        : "Invalid authentication token";
    next(AppError.unauthorized(message));
  }
};

/** 403 unless req.user has one of the allowed roles. Use after authenticate. */
export const authorize =
  (...roles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(AppError.forbidden("You do not have permission to perform this action"));
    }
    next();
  };

/** Narrowing helper for controllers on protected routes. */
export function requireUser(req: Request): AuthUser {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}

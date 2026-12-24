import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { env } from "../config/env";
import { fail, AppError } from "../utils/http";

export type UserRole = "ADMIN" | "CONTENT_EDITOR" | "MEDIA_OPS" | "SUBSCRIPTION_SUPPORT" | "VIEWER";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      user?: AuthUser;
    }
  }
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const id = (req.headers["x-request-id"] as string) || uuidv4();
  req.requestId = id;
  res.setHeader("X-Request-ID", id);
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return fail(res, 401, "UNAUTHORIZED", "Missing or invalid Authorization bearer token.");
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthUser;
    req.user = {
      id: decoded.id,
      email: decoded.email,
      fullName: decoded.fullName,
      role: decoded.role,
    };
    return next();
  } catch {
    return fail(res, 401, "TOKEN_INVALID", "Access token is invalid or expired.");
  }
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    try {
      const decoded = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET) as AuthUser;
      req.user = decoded;
    } catch {
      // ignore invalid optional token
    }
  }
  next();
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return fail(res, 401, "UNAUTHORIZED", "Authentication required.");
    }
    if (req.user.role === "ADMIN" || allowed.includes(req.user.role)) {
      return next();
    }
    return fail(
      res,
      403,
      "FORBIDDEN",
      `Role '${req.user.role}' is not authorized to perform this action.`
    );
  };
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return fail(res, err.statusCode, err.code, err.message, err.details);
  }
  if (err?.name === "ZodError") {
    return fail(res, 400, "VALIDATION_ERROR", "Invalid request payload.", err.flatten());
  }
  console.error("[API_ERROR]", err?.message || err);
  return fail(res, 500, "INTERNAL_ERROR", "An unexpected server error occurred.");
}

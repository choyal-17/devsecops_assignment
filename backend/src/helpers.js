import jwt from "jsonwebtoken";
import { ZodError } from "zod";
import { config } from "./config.js";
import { query } from "./db.js";

export const STAFF_ROLES = new Set(["agent", "admin"]);

export class AppError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(message = "Resource not found.") {
  return new AppError(404, "not_found", message);
}

export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorMiddleware(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  if (err instanceof ZodError) {
    const details = err.errors.map((issue) => ({
      field: issue.path.join(".") || "body",
      message: issue.message,
    }));
    return res.status(422).json({
      error: { code: "validation_error", message: "Some fields are invalid.", details },
    });
  }

  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({
      error: { code: "invalid_json", message: "Request body must be valid JSON.", details: null },
    });
  }

  console.error("[unhandled_error]", err);
  return res.status(500).json({
    error: {
      code: "internal_error",
      message: "Something went wrong on our side. Nothing was changed; please try again.",
      details: null,
    },
  });
}

export function createToken(user) {
  return jwt.sign(
    { sub: String(user.id), role: user.role },
    config.jwtSecret,
    { expiresIn: `${config.jwtExpireMinutes}m` }
  );
}

export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer ")) {
      throw new AppError(401, "unauthenticated", "Please sign in to continue.");
    }
    const token = header.slice(7).trim();
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch {
      throw new AppError(401, "invalid_token", "Your session is invalid or has expired. Please sign in again.");
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new AppError(401, "invalid_token", "Your session is invalid or has expired. Please sign in again.");
    }

    const res = await query(
      "SELECT id, name, email, role, created_at FROM users WHERE id = $1",
      [userId]
    );
    const user = res.rows[0];
    if (!user) {
      throw new AppError(401, "invalid_token", "Your session is invalid or has expired. Please sign in again.");
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireStaff(req, _res, next) {
  if (!req.user || !STAFF_ROLES.has(req.user.role)) {
    return next(new AppError(403, "forbidden", "Support staff access is required."));
  }
  return next();
}

export function requireCustomer(req, _res, next) {
  if (!req.user || req.user.role !== "customer") {
    return next(new AppError(403, "forbidden", "This action is only available to customers."));
  }
  return next();
}

export async function recordAudit(db, action, entityType, entityId, actorId = null, detail = null) {
  await db.query(
    `INSERT INTO audit_events (actor_id, action, entity_type, entity_id, detail)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [actorId, action, entityType, entityId, detail && Object.keys(detail).length > 0 ? JSON.stringify(detail) : null]
  );
}

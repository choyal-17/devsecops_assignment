import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { getPool } from "../db.js";
import { AppError, asyncHandler, createToken, requireAuth } from "../helpers.js";

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required").max(72),
});

router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const body = registerSchema.parse(req.body);
    const email = body.email.toLowerCase();
    const pool = getPool();

    const exists = await pool.query("SELECT id FROM users WHERE email = $1", [
      email,
    ]);
    if (exists.rowCount > 0) {
      throw new AppError(
        409,
        "email_taken",
        "An account with this email already exists."
      );
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    let user;
    try {
      const insertRes = await pool.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'customer')
         RETURNING id, name, email, role`,
        [body.name.trim(), email, passwordHash]
      );
      user = insertRes.rows[0];
    } catch (err) {
      if (err?.code === "23505") {
        throw new AppError(
          409,
          "email_taken",
          "An account with this email already exists."
        );
      }
      throw err;
    }

    return res.status(201).json({
      access_token: createToken(user),
      token_type: "bearer",
      user,
    });
  })
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const body = loginSchema.parse(req.body);
    const email = body.email.toLowerCase();
    const pool = getPool();

    const userRes = await pool.query(
      "SELECT id, name, email, password_hash, role FROM users WHERE email = $1",
      [email]
    );
    const userRow = userRes.rows[0];
    const ok =
      userRow && (await bcrypt.compare(body.password, userRow.password_hash));

    if (!ok) {
      throw new AppError(
        401,
        "bad_credentials",
        "Email or password is incorrect."
      );
    }

    const user = {
      id: userRow.id,
      name: userRow.name,
      email: userRow.email,
      role: userRow.role,
    };

    return res.json({
      access_token: createToken(user),
      token_type: "bearer",
      user,
    });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    return res.json({
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    });
  })
);

export default router;

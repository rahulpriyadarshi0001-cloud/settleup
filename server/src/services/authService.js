import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";

const hashResetToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");

export const registerUser = async ({ name, email, password }) => {
  const existing = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
  if (existing.rows.length > 0) {
    throw new AppError("Email already registered", 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const result = await pool.query(
    "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email, created_at",
    [name, email, passwordHash]
  );
  return result.rows[0];
};

export const loginUser = async ({ email, password }) => {
  const result = await pool.query(
    "SELECT id, name, email, upi_id, password_hash FROM users WHERE email = $1",
    [email]
  );

  if (result.rows.length === 0) {
    throw new AppError("Invalid email or password", 401);
  }

  const user = result.rows[0];
  const isMatch = await bcrypt.compare(password, user.password_hash);

  if (!isMatch) {
    throw new AppError("Invalid email or password", 401);
  }

  const token = jwt.sign(
    { userId: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );

  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, upi_id: user.upi_id || null },
  };
};

export const getUserById = async (userId) => {
  const result = await pool.query(
    "SELECT id, name, email, upi_id, created_at FROM users WHERE id = $1",
    [userId]
  );
  if (result.rows.length === 0) {
    throw new AppError("User not found", 404);
  }
  return result.rows[0];
};

export const updateUserProfile = async ({ userId, name, upiId }) => {
  const existing = await getUserById(userId);
  const nextName = name !== undefined ? name : existing.name;
  const nextUpi = upiId === undefined ? existing.upi_id : upiId === "" ? null : upiId;

  const result = await pool.query(
    `UPDATE users SET name = $1, upi_id = $2
     WHERE id = $3
     RETURNING id, name, email, upi_id, created_at`,
    [nextName, nextUpi, userId]
  );
  return result.rows[0];
};

export const requestPasswordReset = async (email) => {
  const userRes = await pool.query("SELECT id, email FROM users WHERE email = $1", [email]);
  if (userRes.rows.length === 0) {
    // Generic response prevents email enumeration
    return { devResetToken: null };
  }

  const user = userRes.rows[0];
  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  await pool.query(
    "INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1, $2, $3)",
    [user.id, tokenHash, expiresAt]
  );

  return {
    devResetToken: process.env.NODE_ENV === "production" ? null : rawToken,
  };
};

export const resetPassword = async ({ token, newPassword }) => {
  const tokenHash = hashResetToken(token);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const resetRes = await client.query(
      `SELECT id, user_id, expires_at, used_at
       FROM password_resets
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash]
    );

    if (resetRes.rows.length === 0) {
      throw new AppError("Invalid or expired password reset token", 400);
    }

    const row = resetRes.rows[0];
    if (row.used_at || new Date(row.expires_at) < new Date()) {
      throw new AppError("Invalid or expired password reset token", 400);
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await client.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
      passwordHash,
      row.user_id,
    ]);
    await client.query("UPDATE password_resets SET used_at = CURRENT_TIMESTAMP WHERE id = $1", [
      row.id,
    ]);

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

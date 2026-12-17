import bcrypt from "bcryptjs";
import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import jwt from "jsonwebtoken";



export const registerUser = async ({ name , email, password }) => {
  const existing = await pool.query("SELECT id FROM users WHERE email = $1",[email]);
  if (existing.rows.length > 0){
    throw new AppError("Email already registered",409);
  }

  const passwordHash = await bcrypt.hash(password,10);

  const result = await pool.query(
    'INSERT INTO users (name,email,password_hash) VALUES ($1 , $2 , $3 ) RETURNING id, name , email, created_at',[name, email, passwordHash]
  );
  return result.rows[0];
}

export const loginUser = async ({ email, password }) => {
  const result = await pool.query(
    "SELECT id, name, email, password_hash FROM users WHERE email = $1",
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
    user: { id: user.id, name: user.name, email: user.email },
  };
};

export const getUserById = async (userId) => {
  const result = await pool.query(
    "SELECT id, name, email, created_at FROM users WHERE id = $1",
    [userId]
  );
  if (result.rows.length === 0) {
    throw new AppError("User not found", 404);
  }
  return result.rows[0];
};

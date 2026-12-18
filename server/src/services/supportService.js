import pool from "../db/pool.js";

export const createSupportTicket = async ({ userId, category, subject, message }) => {
  const result = await pool.query(
    `INSERT INTO support_tickets (user_id, category, subject, message)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, category, subject, message, status, created_at`,
    [userId, category, subject, message]
  );
  return result.rows[0];
};

export const getUserSupportTickets = async (userId) => {
  const result = await pool.query(
    `SELECT id, category, subject, message, status, created_at
     FROM support_tickets
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );
  return result.rows;
};

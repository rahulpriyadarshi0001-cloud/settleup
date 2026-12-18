import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";

const fetchEnrichedMessage = async (messageId) => {
  const result = await pool.query(
    `SELECT gm.id, gm.group_id, gm.sender_id, u.name AS sender_name, u.email AS sender_email,
            gm.message_type, gm.body, gm.reply_to_expense_id,
            e.title AS reply_expense_title, e.amount_paise AS reply_expense_amount_paise,
            gm.created_at
     FROM group_messages gm
     LEFT JOIN users u ON gm.sender_id = u.id
     LEFT JOIN expenses e ON gm.reply_to_expense_id = e.id
     WHERE gm.id = $1`,
    [messageId]
  );
  return result.rows[0];
};

export const postGroupMessage = async ({
  groupId,
  senderId,
  messageType = "TEXT",
  body,
  replyToExpenseId = null,
}) => {
  if (replyToExpenseId) {
    const expCheck = await pool.query(
      "SELECT id FROM expenses WHERE id = $1 AND group_id = $2 AND deleted_at IS NULL",
      [replyToExpenseId, groupId]
    );
    if (expCheck.rows.length === 0) {
      throw new AppError("Referenced expense not found in this group", 400);
    }
  }

  const inserted = await pool.query(
    `INSERT INTO group_messages (group_id, sender_id, message_type, body, reply_to_expense_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [groupId, senderId, messageType, body, replyToExpenseId]
  );

  const enriched = await fetchEnrichedMessage(inserted.rows[0].id);
  emitToGroup(groupId, "new_message", enriched);
  return enriched;
};

export const postSystemMessage = async ({
  groupId,
  actorId,
  body,
  replyToExpenseId = null,
}) => {
  return postGroupMessage({
    groupId,
    senderId: actorId,
    messageType: "SYSTEM",
    body,
    replyToExpenseId,
  });
};

export const getGroupMessages = async (groupId, limit = 80) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 80, 1), 200);
  const result = await pool.query(
    `SELECT * FROM (
       SELECT gm.id, gm.group_id, gm.sender_id, u.name AS sender_name, u.email AS sender_email,
              gm.message_type, gm.body, gm.reply_to_expense_id,
              e.title AS reply_expense_title, e.amount_paise AS reply_expense_amount_paise,
              gm.created_at
       FROM group_messages gm
       LEFT JOIN users u ON gm.sender_id = u.id
       LEFT JOIN expenses e ON gm.reply_to_expense_id = e.id
       WHERE gm.group_id = $1
       ORDER BY gm.created_at DESC, gm.id DESC
       LIMIT $2
     ) sub
     ORDER BY created_at ASC, id ASC`,
    [groupId, safeLimit]
  );
  return result.rows;
};

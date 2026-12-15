import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { calculateEqualSplits } from "../utils/splitCalculator.js";

export const createExpense = async ({
  groupId,
  requesterId,
  title,
  amountPaise,
  paidBy,
  splitType,
  participantIds,
}) => {
  const payerId = paidBy || requesterId;

  // 1. Calculate equal splits (validates non-empty & unique participantIds)
  const splits = calculateEqualSplits(amountPaise, participantIds);

  // 2. Verify payer AND all participants belong to this group
  const usersToCheck = [...new Set([payerId, ...participantIds])];
  const memberCheck = await pool.query(
    "SELECT user_id FROM group_members WHERE group_id = $1 AND user_id = ANY($2::int[])",
    [groupId, usersToCheck]
  );

  if (memberCheck.rows.length !== usersToCheck.length) {
    throw new AppError("Payer and all participants must be members of this group", 400);
  }

  // 3. ACID Transaction: insert expense + batch insert splits
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const expenseResult = await client.query(
      `INSERT INTO expenses (group_id, paid_by, title, amount_paise, split_type)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, group_id, paid_by, title, amount_paise, split_type, created_at`,
      [groupId, payerId, title, amountPaise, splitType]
    );
    const expense = expenseResult.rows[0];

    
    const userIds = splits.map((s) => s.userId);
    const owedAmounts = splits.map((s) => s.owedPaise);

    await client.query(
      `INSERT INTO expense_splits (expense_id, user_id, owed_paise)
       SELECT $1, u, o FROM UNNEST($2::int[], $3::int[]) AS t(u, o)`,
      [expense.id, userIds, owedAmounts]
    );

    await client.query("COMMIT");
    return { ...expense, splits };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};
import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { computeExpenseSplits } from "../utils/splitCalculator.js";

export const createExpense = async ({
  groupId,
  requesterId,
  title,
  amountPaise,
  paidBy,
  splitType,
  participantIds,
  splits: rawSplits,
}) => {
  const payerId = paidBy || requesterId;

  // 1. Compute and validate normalized splits ({ userId, owedPaise }[])
  const computedSplits = computeExpenseSplits({
    amountPaise,
    splitType,
    participantIds,
    splits: rawSplits,
  });

  // 2. Verify payer AND every split participant belong to this group
  const splitUserIds = computedSplits.map((s) => s.userId);
  const usersToCheck = [...new Set([payerId, ...splitUserIds])];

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

    const userIds = computedSplits.map((s) => s.userId);
    const owedAmounts = computedSplits.map((s) => s.owedPaise);

    await client.query(
      `INSERT INTO expense_splits (expense_id, user_id, owed_paise)
       SELECT $1, u, o FROM UNNEST($2::int[], $3::int[]) AS t(u, o)`,
      [expense.id, userIds, owedAmounts]
    );

    await client.query("COMMIT");
    return { ...expense, splits: computedSplits };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

export const getGroupExpenses = async ({ groupId, page = 1, limit = 10 }) => {
  const parsedPage = Number(page);
  const parsedLimit = Number(limit);
  const safePage = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const safeLimit =
    Number.isInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 50) : 10;
  const offset = (safePage - 1) * safeLimit;

  const [countRes, expensesRes] = await Promise.all([
    pool.query("SELECT COUNT(*)::int AS total FROM expenses WHERE group_id = $1", [groupId]),
    pool.query(
      `SELECT e.id, e.group_id, e.paid_by, u.name AS paid_by_name, u.email AS paid_by_email,
              e.title, e.amount_paise, e.split_type, e.created_at
       FROM expenses e
       INNER JOIN users u ON e.paid_by = u.id
       WHERE e.group_id = $1
       ORDER BY e.created_at DESC, e.id DESC
       LIMIT $2 OFFSET $3`,
      [groupId, safeLimit, offset]
    ),
  ]);

  const totalCount = countRes.rows[0].total;
  const totalPages = Math.max(1, Math.ceil(totalCount / safeLimit));
  const expenses = expensesRes.rows;

  if (expenses.length === 0) {
    return {
      expenses: [],
      pagination: { page: safePage, limit: safeLimit, totalCount, totalPages },
    };
  }

  const expenseIds = expenses.map((e) => e.id);
  const splitsRes = await pool.query(
    `SELECT es.expense_id, es.user_id, u.name AS user_name, u.email AS user_email, es.owed_paise
     FROM expense_splits es
     INNER JOIN users u ON es.user_id = u.id
     WHERE es.expense_id = ANY($1::int[])
     ORDER BY es.id ASC`,
    [expenseIds]
  );

  const splitsByExpense = new Map();
  for (const row of splitsRes.rows) {
    if (!splitsByExpense.has(row.expense_id)) {
      splitsByExpense.set(row.expense_id, []);
    }
    splitsByExpense.get(row.expense_id).push({
      userId: row.user_id,
      userName: row.user_name,
      userEmail: row.user_email,
      owedPaise: row.owed_paise,
    });
  }

  const enrichedExpenses = expenses.map((exp) => ({
    ...exp,
    splits: splitsByExpense.get(exp.id) || [],
  }));

  return {
    expenses: enrichedExpenses,
    pagination: { page: safePage, limit: safeLimit, totalCount, totalPages },
  };
};

export const deleteExpense = async ({ expenseId, requesterId }) => {
  if (!Number.isInteger(expenseId) || expenseId <= 0) {
    throw new AppError("Invalid expense ID", 400);
  }

  const existingRes = await pool.query(
    `SELECT e.id, e.group_id, e.paid_by, e.title, e.amount_paise, g.created_by AS group_creator_id
     FROM expenses e
     INNER JOIN groups g ON e.group_id = g.id
     WHERE e.id = $1`,
    [expenseId]
  );

  if (existingRes.rows.length === 0) {
    throw new AppError("Expense not found", 404);
  }

  const expense = existingRes.rows[0];
  const isPayer = expense.paid_by === requesterId;
  const isGroupCreator = expense.group_creator_id === requesterId;

  if (!isPayer && !isGroupCreator) {
    throw new AppError(
      "Access denied. Only the expense payer or group creator can delete this expense.",
      403
    );
  }

  await pool.query("DELETE FROM expenses WHERE id = $1", [expenseId]);

  return {
    id: expense.id,
    group_id: expense.group_id,
    title: expense.title,
    amount_paise: expense.amount_paise,
  };
};

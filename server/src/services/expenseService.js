import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";
import { convertMinorUnitsToINRPaise, getFxRates } from "../utils/fxRates.js";
import { computeExpenseSplits } from "../utils/splitCalculator.js";
import { logActivity } from "./activityService.js";
import { postSystemMessage } from "./chatService.js";

const formatINR = (paise) => `₹${(paise / 100).toFixed(2)}`;

const resolveAmountAndSplits = async ({
  amountPaise,
  currencyCode = "INR",
  splitType,
  participantIds,
  splits: rawSplits,
}) => {
  const code = String(currencyCode || "INR").toUpperCase();
  if (code === "INR") {
    const computedSplits = computeExpenseSplits({
      amountPaise,
      splitType,
      participantIds,
      splits: rawSplits,
    });
    return {
      inrAmountPaise: amountPaise,
      currencyCode: "INR",
      originalAmountPaise: amountPaise,
      computedSplits,
    };
  }

  const { rates } = await getFxRates();
  const inrAmountPaise = convertMinorUnitsToINRPaise(amountPaise, code, rates);

  if (splitType === "EXACT") {
    // Validate original currency exact splits first before scaling to INR
    const baseExact = computeExpenseSplits({
      amountPaise,
      splitType: "EXACT",
      splits: rawSplits,
    });
    const converted = baseExact.map((s) => ({
      userId: s.userId,
      owedPaise: Math.round((s.owedPaise / amountPaise) * inrAmountPaise),
    }));
    const diff = inrAmountPaise - converted.reduce((acc, s) => acc + s.owedPaise, 0);
    if (diff !== 0 && converted.length > 0) {
      converted[0].owedPaise += diff;
    }
    return {
      inrAmountPaise,
      currencyCode: code,
      originalAmountPaise: amountPaise,
      computedSplits: converted,
    };
  }

  const computedSplits = computeExpenseSplits({
    amountPaise: inrAmountPaise,
    splitType,
    participantIds,
    splits: rawSplits,
  });

  return {
    inrAmountPaise,
    currencyCode: code,
    originalAmountPaise: amountPaise,
    computedSplits,
  };
};

const verifyGroupParticipants = async (db, groupId, payerId, participantIds) => {
  const usersToCheck = [...new Set([payerId, ...participantIds])];
  const memberCheck = await db.query(
    "SELECT user_id FROM group_members WHERE group_id = $1 AND user_id = ANY($2::int[])",
    [groupId, usersToCheck]
  );
  if (memberCheck.rows.length !== usersToCheck.length) {
    throw new AppError("Payer and all participants must be members of this group", 400);
  }
};

export const createExpense = async ({
  groupId,
  requesterId,
  title,
  amountPaise,
  paidBy,
  splitType,
  participantIds,
  splits: rawSplits,
  category = "General",
  currencyCode = "INR",
  receiptUrl = null,
  idempotencyKey = null,
}) => {
  if (idempotencyKey) {
    const existingRes = await pool.query(
      `SELECT id, group_id, paid_by, title, category, amount_paise, split_type,
              receipt_url, currency_code, original_amount_paise, created_at
       FROM expenses WHERE idempotency_key = $1 AND deleted_at IS NULL`,
      [idempotencyKey]
    );
    if (existingRes.rows.length > 0) {
      return { ...existingRes.rows[0], _idempotentHit: true };
    }
  }

  const payerId = paidBy || requesterId;
  const normalizedReceipt = receiptUrl && receiptUrl.trim() ? receiptUrl.trim() : null;

  const {
    inrAmountPaise,
    currencyCode: resolvedCurrency,
    originalAmountPaise,
    computedSplits,
  } = await resolveAmountAndSplits({
    amountPaise,
    currencyCode,
    splitType,
    participantIds,
    splits: rawSplits,
  });

  await verifyGroupParticipants(
    pool,
    groupId,
    payerId,
    computedSplits.map((s) => s.userId)
  );

  const client = await pool.connect();
  let expense;
  try {
    await client.query("BEGIN");

    const expenseResult = await client.query(
      `INSERT INTO expenses
        (group_id, paid_by, title, category, amount_paise, split_type, receipt_url, idempotency_key, currency_code, original_amount_paise)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, group_id, paid_by, title, category, amount_paise, split_type, receipt_url, currency_code, original_amount_paise, created_at`,
      [
        groupId,
        payerId,
        title,
        category,
        inrAmountPaise,
        splitType,
        normalizedReceipt,
        idempotencyKey,
        resolvedCurrency,
        originalAmountPaise,
      ]
    );
    expense = expenseResult.rows[0];

    const userIds = computedSplits.map((s) => s.userId);
    const owedAmounts = computedSplits.map((s) => s.owedPaise);

    await client.query(
      `INSERT INTO expense_splits (expense_id, user_id, owed_paise)
       SELECT $1, u, o FROM UNNEST($2::int[], $3::int[]) AS t(u, o)`,
      [expense.id, userIds, owedAmounts]
    );

    const actorRes = await client.query("SELECT name FROM users WHERE id = $1", [requesterId]);
    const actorName = actorRes.rows[0]?.name || "Someone";
    const fxTag =
      resolvedCurrency !== "INR"
        ? ` [${resolvedCurrency} ${(originalAmountPaise / 100).toFixed(2)}]`
        : "";
    const summary = `${actorName} added "${title}" (${formatINR(inrAmountPaise)}${fxTag})`;

    await logActivity(client, {
      groupId,
      actorId: requesterId,
      action: "EXPENSE_ADDED",
      entityType: "expense",
      entityId: expense.id,
      summary,
      metadata: {
        amountPaise: inrAmountPaise,
        splitType,
        category,
        currencyCode: resolvedCurrency,
      },
    });

    await client.query("COMMIT");

    await postSystemMessage({
      groupId,
      actorId: requesterId,
      body: summary,
      replyToExpenseId: expense.id,
    });
    emitToGroup(groupId, "group_updated", { groupId });

    return { ...expense, splits: computedSplits };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

export const updateExpense = async ({
  expenseId,
  requesterId,
  title,
  amountPaise,
  paidBy,
  splitType,
  participantIds,
  splits: rawSplits,
  category = "General",
  currencyCode = "INR",
  receiptUrl,
}) => {
  if (!Number.isInteger(expenseId) || expenseId <= 0) {
    throw new AppError("Invalid expense ID", 400);
  }

  const existingRes = await pool.query(
    `SELECT e.id, e.group_id, e.paid_by, e.title, e.amount_paise, e.receipt_url, g.created_by AS group_creator_id
     FROM expenses e
     INNER JOIN groups g ON e.group_id = g.id
     WHERE e.id = $1 AND e.deleted_at IS NULL`,
    [expenseId]
  );

  if (existingRes.rows.length === 0) {
    throw new AppError("Expense not found", 404);
  }

  const existing = existingRes.rows[0];
  if (existing.paid_by !== requesterId && existing.group_creator_id !== requesterId) {
    throw new AppError(
      "Access denied. Only the expense payer or group creator can edit this expense.",
      403
    );
  }

  const payerId = paidBy || existing.paid_by;
  const nextReceipt =
    receiptUrl === undefined
      ? existing.receipt_url
      : receiptUrl && receiptUrl.trim()
        ? receiptUrl.trim()
        : null;

  const {
    inrAmountPaise,
    currencyCode: resolvedCurrency,
    originalAmountPaise,
    computedSplits,
  } = await resolveAmountAndSplits({
    amountPaise,
    currencyCode,
    splitType,
    participantIds,
    splits: rawSplits,
  });

  await verifyGroupParticipants(
    pool,
    existing.group_id,
    payerId,
    computedSplits.map((s) => s.userId)
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const updatedRes = await client.query(
      `UPDATE expenses
       SET title = $1, category = $2, amount_paise = $3, paid_by = $4, split_type = $5,
           receipt_url = $6, currency_code = $7, original_amount_paise = $8,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $9 AND deleted_at IS NULL
       RETURNING id, group_id, paid_by, title, category, amount_paise, split_type, receipt_url, currency_code, original_amount_paise, created_at, updated_at`,
      [
        title,
        category,
        inrAmountPaise,
        payerId,
        splitType,
        nextReceipt,
        resolvedCurrency,
        originalAmountPaise,
        expenseId,
      ]
    );
    const updatedExpense = updatedRes.rows[0];

    await client.query("DELETE FROM expense_splits WHERE expense_id = $1", [expenseId]);

    const userIds = computedSplits.map((s) => s.userId);
    const owedAmounts = computedSplits.map((s) => s.owedPaise);

    await client.query(
      `INSERT INTO expense_splits (expense_id, user_id, owed_paise)
       SELECT $1, u, o FROM UNNEST($2::int[], $3::int[]) AS t(u, o)`,
      [expenseId, userIds, owedAmounts]
    );

    const actorRes = await client.query("SELECT name FROM users WHERE id = $1", [requesterId]);
    const actorName = actorRes.rows[0]?.name || "Someone";
    const summary = `${actorName} edited "${title}" (${formatINR(existing.amount_paise)} → ${formatINR(inrAmountPaise)})`;

    await logActivity(client, {
      groupId: existing.group_id,
      actorId: requesterId,
      action: "EXPENSE_EDITED",
      entityType: "expense",
      entityId: expenseId,
      summary,
      metadata: {
        oldTitle: existing.title,
        oldAmountPaise: existing.amount_paise,
        newTitle: title,
        newAmountPaise: inrAmountPaise,
      },
    });

    await client.query("COMMIT");

    await postSystemMessage({
      groupId: existing.group_id,
      actorId: requesterId,
      body: summary,
      replyToExpenseId: expenseId,
    });
    emitToGroup(existing.group_id, "group_updated", { groupId: existing.group_id });

    return { ...updatedExpense, splits: computedSplits };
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
    Number.isInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 500) : 10;
  const offset = (safePage - 1) * safeLimit;

  const [countRes, expensesRes] = await Promise.all([
    pool.query(
      "SELECT COUNT(*)::int AS total FROM expenses WHERE group_id = $1 AND deleted_at IS NULL",
      [groupId]
    ),
    pool.query(
      `SELECT e.id, e.group_id, e.paid_by, u.name AS paid_by_name, u.email AS paid_by_email,
              e.title, e.category, e.amount_paise, e.split_type, e.receipt_url,
              e.currency_code, e.original_amount_paise, e.created_at, e.updated_at
       FROM expenses e
       INNER JOIN users u ON e.paid_by = u.id
       WHERE e.group_id = $1 AND e.deleted_at IS NULL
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
     WHERE e.id = $1 AND e.deleted_at IS NULL`,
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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Soft delete preserves audit trail & prevents silent ledger tampering
    await client.query(
      "UPDATE expenses SET deleted_at = CURRENT_TIMESTAMP WHERE id = $1",
      [expenseId]
    );

    const actorRes = await client.query("SELECT name FROM users WHERE id = $1", [requesterId]);
    const actorName = actorRes.rows[0]?.name || "Someone";
    const summary = `${actorName} deleted "${expense.title}" (${formatINR(expense.amount_paise)})`;

    await logActivity(client, {
      groupId: expense.group_id,
      actorId: requesterId,
      action: "EXPENSE_DELETED",
      entityType: "expense",
      entityId: expense.id,
      summary,
      metadata: { title: expense.title, amountPaise: expense.amount_paise },
    });

    await client.query("COMMIT");

    await postSystemMessage({
      groupId: expense.group_id,
      actorId: requesterId,
      body: summary,
    });
    emitToGroup(expense.group_id, "group_updated", { groupId: expense.group_id });

    return {
      id: expense.id,
      group_id: expense.group_id,
      title: expense.title,
      amount_paise: expense.amount_paise,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};


export const getGroupAnalytics = async (groupId) => {
  const [catRes, memberRes, summaryRes] = await Promise.all([
    pool.query(
      `SELECT COALESCE(category, 'General') AS category,
              COALESCE(SUM(amount_paise), 0)::int AS total_paise,
              COUNT(*)::int AS count
       FROM expenses
       WHERE group_id = $1 AND deleted_at IS NULL
       GROUP BY COALESCE(category, 'General')
       ORDER BY total_paise DESC`,
      [groupId]
    ),
    pool.query(
      `SELECT u.id AS user_id, u.name,
              COALESCE(SUM(e.amount_paise), 0)::int AS total_paid_paise,
              COUNT(e.id)::int AS expense_count
       FROM group_members gm
       INNER JOIN users u ON gm.user_id = u.id
       LEFT JOIN expenses e
         ON e.paid_by = u.id AND e.group_id = gm.group_id AND e.deleted_at IS NULL
       WHERE gm.group_id = $1
       GROUP BY u.id, u.name
       ORDER BY total_paid_paise DESC`,
      [groupId]
    ),
    pool.query(
      `SELECT COALESCE(SUM(amount_paise), 0)::int AS total_spend_paise,
              COUNT(*)::int AS total_expenses
       FROM expenses
       WHERE group_id = $1 AND deleted_at IS NULL`,
      [groupId]
    ),
  ]);

  return {
    totalSpendPaise: summaryRes.rows[0]?.total_spend_paise || 0,
    totalExpenses: summaryRes.rows[0]?.total_expenses || 0,
    byCategory: catRes.rows.map((r) => ({
      category: r.category,
      totalPaise: r.total_paise,
      count: r.count,
    })),
    byMember: memberRes.rows.map((r) => ({
      userId: r.user_id,
      name: r.name,
      totalPaidPaise: r.total_paid_paise,
      expenseCount: r.expense_count,
    })),
  };
};

const escapeCsv = (val) => {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const exportGroupLedgerCsv = async (groupId) => {
  const { expenses } = await getGroupExpenses({ groupId, page: 1, limit: 500 });
  const header = [
    "Expense ID",
    "Date",
    "Title",
    "Category",
    "Paid By",
    "Split Type",
    "Currency",
    "Original Amount",
    "INR Amount",
    "Splits Breakdown",
  ].join(",");

  const rows = expenses.map((e) => {
    const splitsText = (e.splits || [])
      .map((s) => `${s.userName}: ₹${(s.owedPaise / 100).toFixed(2)}`)
      .join(" | ");
    const origAmt =
      ((e.original_amount_paise || e.amount_paise) / 100).toFixed(2);
    const inrAmt = (e.amount_paise / 100).toFixed(2);
    return [
      e.id,
      new Date(e.created_at).toISOString(),
      escapeCsv(e.title),
      escapeCsv(e.category || "General"),
      escapeCsv(e.paid_by_name),
      e.split_type,
      e.currency_code || "INR",
      origAmt,
      inrAmt,
      escapeCsv(splitsText),
    ].join(",");
  });

  return [header, ...rows].join("\n");
};

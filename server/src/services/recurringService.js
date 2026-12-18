import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";
import { computeExpenseSplits } from "../utils/splitCalculator.js";
import { logActivity } from "./activityService.js";
import { postSystemMessage } from "./chatService.js";

const advanceNextRun = (date, interval) => {
  const next = new Date(date);
  if (interval === "WEEKLY") {
    next.setDate(next.getDate() + 7);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
};

export const createRecurringExpense = async ({
  groupId,
  requesterId,
  title,
  category = "Utilities",
  amountPaise,
  paidBy,
  splitType,
  participantIds,
  splits,
  interval,
  startNow = false,
}) => {
  const payerId = paidBy || requesterId;

  // Validate splits immediately before saving schedule
  const computedSplits = computeExpenseSplits({
    amountPaise,
    splitType,
    participantIds,
    splits,
  });

  const usersToCheck = [...new Set([payerId, ...computedSplits.map((s) => s.userId)])];
  const memberCheck = await pool.query(
    "SELECT user_id FROM group_members WHERE group_id = $1 AND user_id = ANY($2::int[])",
    [groupId, usersToCheck]
  );
  if (memberCheck.rows.length !== usersToCheck.length) {
    throw new AppError("Payer and all participants must be members of this group", 400);
  }

  const splitConfig = splitType === "EQUAL" ? { participantIds } : { splits };
  const intervalSql = interval === "WEEKLY" ? "7 days" : "1 month";

  const result = await pool.query(
    `INSERT INTO recurring_expenses
      (group_id, paid_by, title, category, amount_paise, split_type, split_config_json, interval, next_run_at)
     VALUES (
       $1, $2, $3, $4, $5, $6, $7::jsonb, $8,
       CASE WHEN $9::boolean THEN CURRENT_TIMESTAMP ELSE CURRENT_TIMESTAMP + ($10)::interval END
     )
     RETURNING *`,
    [
      groupId,
      payerId,
      title,
      category,
      amountPaise,
      splitType,
      JSON.stringify(splitConfig),
      interval,
      Boolean(startNow),
      intervalSql,
    ]
  );

  const created = result.rows[0];
  if (startNow) {
    await runDueRecurringExpenses(groupId);
    const refreshed = await pool.query("SELECT * FROM recurring_expenses WHERE id = $1", [created.id]);
    return refreshed.rows[0];
  }
  return created;
};

export const getGroupRecurringExpenses = async (groupId) => {
  const result = await pool.query(
    `SELECT r.*, u.name AS paid_by_name
     FROM recurring_expenses r
     INNER JOIN users u ON r.paid_by = u.id
     WHERE r.group_id = $1
     ORDER BY r.is_active DESC, r.next_run_at ASC`,
    [groupId]
  );
  return result.rows;
};

export const toggleRecurringExpense = async ({ groupId, recurringId, isActive }) => {
  const result = await pool.query(
    `UPDATE recurring_expenses
     SET is_active = $1
     WHERE id = $2 AND group_id = $3
     RETURNING *`,
    [Boolean(isActive), recurringId, groupId]
  );
  if (result.rows.length === 0) {
    throw new AppError("Recurring expense rule not found", 404);
  }
  return result.rows[0];
};

export const deleteRecurringExpense = async ({ groupId, recurringId }) => {
  const result = await pool.query(
    "DELETE FROM recurring_expenses WHERE id = $1 AND group_id = $2 RETURNING id",
    [recurringId, groupId]
  );
  if (result.rows.length === 0) {
    throw new AppError("Recurring expense rule not found", 404);
  }
  return true;
};

/**
 * Finds all active recurring rules where next_run_at <= NOW() (optionally scoped to groupId)
 * and posts real expense + split rows atomically inside SQL transactions.
 */
export const runDueRecurringExpenses = async (groupId = null) => {
  const query = groupId
    ? `SELECT * FROM recurring_expenses WHERE is_active = true AND group_id = $1 AND next_run_at <= CURRENT_TIMESTAMP`
    : `SELECT * FROM recurring_expenses WHERE is_active = true AND next_run_at <= CURRENT_TIMESTAMP`;

  const dueRes = await pool.query(query, groupId ? [groupId] : []);
  const generated = [];

  for (const rule of dueRes.rows) {
    const config = rule.split_config_json || {};
    let computedSplits;
    try {
      computedSplits = computeExpenseSplits({
        amountPaise: rule.amount_paise,
        splitType: rule.split_type,
        participantIds: config.participantIds,
        splits: config.splits,
      });
    } catch {
      continue;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const lockRes = await client.query(
        "SELECT * FROM recurring_expenses WHERE id = $1 AND is_active = true AND next_run_at <= CURRENT_TIMESTAMP FOR UPDATE",
        [rule.id]
      );
      if (lockRes.rows.length === 0) {
        await client.query("COMMIT");
        continue;
      }

      const expRes = await client.query(
        `INSERT INTO expenses (group_id, paid_by, title, category, amount_paise, split_type)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, group_id, paid_by, title, category, amount_paise, split_type, created_at`,
        [rule.group_id, rule.paid_by, rule.title, rule.category || "Utilities", rule.amount_paise, rule.split_type]
      );
      const expense = expRes.rows[0];

      await client.query(
        `INSERT INTO expense_splits (expense_id, user_id, owed_paise)
         SELECT $1, u, o FROM UNNEST($2::int[], $3::int[]) AS t(u, o)`,
        [
          expense.id,
          computedSplits.map((s) => s.userId),
          computedSplits.map((s) => s.owedPaise),
        ]
      );

      const intervalSql = rule.interval === "WEEKLY" ? "7 days" : "1 month";
      await client.query(
        `UPDATE recurring_expenses SET last_run_at = CURRENT_TIMESTAMP, next_run_at = CURRENT_TIMESTAMP + ($1)::interval WHERE id = $2`,
        [intervalSql, rule.id]
      );

      const summary = `Recurring ${rule.interval.toLowerCase()} bill auto-posted: "${rule.title}" (₹${(
        rule.amount_paise / 100
      ).toFixed(2)})`;

      await logActivity(client, {
        groupId: rule.group_id,
        actorId: rule.paid_by,
        action: "EXPENSE_ADDED",
        entityType: "expense",
        entityId: expense.id,
        summary,
        metadata: { recurringId: rule.id, interval: rule.interval },
      });

      await client.query("COMMIT");

      await postSystemMessage({
        groupId: rule.group_id,
        actorId: rule.paid_by,
        body: summary,
        replyToExpenseId: expense.id,
      });
      emitToGroup(rule.group_id, "group_updated", { groupId: rule.group_id });

      generated.push(expense);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }

  return generated;
};

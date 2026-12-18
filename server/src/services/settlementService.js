import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";
import { simplifyDebts } from "../utils/debtSimplifier.js";
import { logActivity } from "./activityService.js";
import { postSystemMessage } from "./chatService.js";

export const getGroupBalances = async (groupId) => {
  const [membersRes, paidRes, owedRes, settledOutRes, settledInRes, historyRes] =
    await Promise.all([
      pool.query(
        `SELECT u.id AS user_id, u.name, u.email
         FROM group_members gm
         INNER JOIN users u ON gm.user_id = u.id
         WHERE gm.group_id = $1
         ORDER BY u.id ASC`,
        [groupId]
      ),
      pool.query(
        `SELECT paid_by AS user_id, COALESCE(SUM(amount_paise), 0)::int AS total_paid
         FROM expenses
         WHERE group_id = $1 AND deleted_at IS NULL
         GROUP BY paid_by`,
        [groupId]
      ),
      pool.query(
        `SELECT es.user_id, COALESCE(SUM(es.owed_paise), 0)::int AS total_owed
         FROM expense_splits es
         INNER JOIN expenses e ON es.expense_id = e.id
         WHERE e.group_id = $1 AND e.deleted_at IS NULL
         GROUP BY es.user_id`,
        [groupId]
      ),
      pool.query(
        `SELECT from_user AS user_id, COALESCE(SUM(amount_paise), 0)::int AS total_settled_out
         FROM settlements
         WHERE group_id = $1
         GROUP BY from_user`,
        [groupId]
      ),
      pool.query(
        `SELECT to_user AS user_id, COALESCE(SUM(amount_paise), 0)::int AS total_settled_in
         FROM settlements
         WHERE group_id = $1
         GROUP BY to_user`,
        [groupId]
      ),
      pool.query(
        `SELECT s.id, s.from_user, fu.name AS from_name, s.to_user, tu.name AS to_name,
                s.amount_paise, s.settled_at
         FROM settlements s
         INNER JOIN users fu ON s.from_user = fu.id
         INNER JOIN users tu ON s.to_user = tu.id
         WHERE s.group_id = $1
         ORDER BY s.settled_at DESC, s.id DESC
         LIMIT 30`,
        [groupId]
      ),
    ]);

  const toMap = (rows, key) => {
    const map = new Map();
    for (const r of rows) map.set(r.user_id, r[key]);
    return map;
  };

  const paidMap = toMap(paidRes.rows, "total_paid");
  const owedMap = toMap(owedRes.rows, "total_owed");
  const outMap = toMap(settledOutRes.rows, "total_settled_out");
  const inMap = toMap(settledInRes.rows, "total_settled_in");

  const balances = membersRes.rows.map((m) => {
    const totalPaidPaise = paidMap.get(m.user_id) || 0;
    const totalOwedPaise = owedMap.get(m.user_id) || 0;
    const settlementsPaidPaise = outMap.get(m.user_id) || 0;
    const settlementsReceivedPaise = inMap.get(m.user_id) || 0;

    const netPaise =
      totalPaidPaise - totalOwedPaise + settlementsPaidPaise - settlementsReceivedPaise;

    return {
      userId: m.user_id,
      name: m.name,
      email: m.email,
      totalPaidPaise,
      totalOwedPaise,
      settlementsPaidPaise,
      settlementsReceivedPaise,
      netPaise,
    };
  });

  const simplifiedDebts = simplifyDebts(balances);

  return {
    balances,
    simplifiedDebts,
    settlements: historyRes.rows,
  };
};

export const recordSettlement = async ({
  groupId,
  requesterId,
  fromUser,
  toUser,
  amountPaise,
}) => {
  if (fromUser === toUser) {
    throw new AppError("Cannot record a settlement with yourself", 400);
  }

  const usersToCheck = [fromUser, toUser];
  const memberCheck = await pool.query(
    `SELECT gm.user_id, u.name
     FROM group_members gm
     INNER JOIN users u ON gm.user_id = u.id
     WHERE gm.group_id = $1 AND gm.user_id = ANY($2::int[])`,
    [groupId, usersToCheck]
  );

  if (memberCheck.rows.length !== 2) {
    throw new AppError("Both payer and receiver must be members of this group", 400);
  }

  const nameMap = new Map(memberCheck.rows.map((r) => [r.user_id, r.name]));
  const fromName = nameMap.get(fromUser) || "Member";
  const toName = nameMap.get(toUser) || "Member";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query(
      `INSERT INTO settlements (group_id, from_user, to_user, amount_paise)
       VALUES ($1, $2, $3, $4)
       RETURNING id, group_id, from_user, to_user, amount_paise, settled_at`,
      [groupId, fromUser, toUser, amountPaise]
    );
    const settlement = result.rows[0];
    const summary = `${fromName} settled ₹${(amountPaise / 100).toFixed(2)} with ${toName}`;

    await logActivity(client, {
      groupId,
      actorId: requesterId || fromUser,
      action: "SETTLED",
      entityType: "settlement",
      entityId: settlement.id,
      summary,
      metadata: { fromUser, toUser, amountPaise },
    });

    await client.query("COMMIT");

    await postSystemMessage({
      groupId,
      actorId: requesterId || fromUser,
      body: summary,
    });
    emitToGroup(groupId, "group_updated", { groupId });

    return settlement;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";
import { logActivity } from "./activityService.js";
import { postSystemMessage } from "./chatService.js";

export const createGroup = async ({ name, userId }) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const groupResult = await client.query(
      "INSERT INTO groups (name, created_by) VALUES ($1, $2) RETURNING id, name, created_by, created_at",
      [name, userId]
    );
    const group = groupResult.rows[0];

    await client.query(
      "INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'admin')",
      [group.id, userId]
    );

    const userRes = await client.query("SELECT name FROM users WHERE id = $1", [userId]);
    const creatorName = userRes.rows[0]?.name || "Someone";

    await logActivity(client, {
      groupId: group.id,
      actorId: userId,
      action: "GROUP_CREATED",
      entityType: "group",
      entityId: group.id,
      summary: `${creatorName} created group "${name}"`,
    });

    await client.query("COMMIT");
    return group;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

export const getUserGroups = async (userId) => {
  const result = await pool.query(
    `SELECT g.id, g.name, g.created_by, g.created_at, gm.role,
       (SELECT COUNT(*)::int FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
       (
         COALESCE((SELECT SUM(e.amount_paise) FROM expenses e WHERE e.group_id = g.id AND e.deleted_at IS NULL AND e.paid_by = $1), 0)
         - COALESCE((SELECT SUM(es.owed_paise) FROM expense_splits es INNER JOIN expenses e ON es.expense_id = e.id WHERE e.group_id = g.id AND e.deleted_at IS NULL AND es.user_id = $1), 0)
         + COALESCE((SELECT SUM(s.amount_paise) FROM settlements s WHERE s.group_id = g.id AND s.from_user = $1), 0)
         - COALESCE((SELECT SUM(s.amount_paise) FROM settlements s WHERE s.group_id = g.id AND s.to_user = $1), 0)
       )::int AS my_balance_paise
     FROM groups g
     INNER JOIN group_members gm ON g.id = gm.group_id
     WHERE gm.user_id = $1
     ORDER BY g.created_at DESC`,
    [userId]
  );
  return result.rows;
};

export const getGroupById = async (groupId) => {
  const [groupRes, membersRes] = await Promise.all([
    pool.query(
      "SELECT id, name, created_by, created_at FROM groups WHERE id = $1",
      [groupId]
    ),
    pool.query(
      `SELECT u.id, u.name, u.email, u.upi_id, gm.role, gm.joined_at
       FROM group_members gm
       INNER JOIN users u ON gm.user_id = u.id
       WHERE gm.group_id = $1
       ORDER BY gm.joined_at ASC`,
      [groupId]
    ),
  ]);

  if (groupRes.rows.length === 0) {
    throw new AppError("Group not found", 404);
  }

  return {
    ...groupRes.rows[0],
    members: membersRes.rows,
  };
};

export const addMemberByEmail = async ({ groupId, requesterId, email }) => {
  const userRes = await pool.query(
    "SELECT id, name, email FROM users WHERE email = $1",
    [email]
  );
  if (userRes.rows.length === 0) {
    throw new AppError("No user found with this email", 404);
  }
  const userToAdd = userRes.rows[0];

  const existing = await pool.query(
    "SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2",
    [groupId, userToAdd.id]
  );
  if (existing.rows.length > 0) {
    throw new AppError("User is already a member of this group", 409);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(
      "INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')",
      [groupId, userToAdd.id]
    );

    const actorRes = await client.query("SELECT name FROM users WHERE id = $1", [requesterId]);
    const actorName = actorRes.rows[0]?.name || "Someone";
    const summary = `${actorName} added ${userToAdd.name} to the group`;

    await logActivity(client, {
      groupId,
      actorId: requesterId || userToAdd.id,
      action: "MEMBER_ADDED",
      entityType: "member",
      entityId: userToAdd.id,
      summary,
    });

    await client.query("COMMIT");

    await postSystemMessage({
      groupId,
      actorId: requesterId || userToAdd.id,
      body: summary,
    });
    emitToGroup(groupId, "group_updated", { groupId });

    return { ...userToAdd, role: "member" };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

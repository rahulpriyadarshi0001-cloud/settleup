import crypto from "node:crypto";
import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";
import { logActivity } from "./activityService.js";
import { postSystemMessage } from "./chatService.js";

const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

export const createGroupInvite = async ({ groupId, userId, maxUses = 20 }) => {
  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await pool.query(
    `INSERT INTO group_invites (group_id, token_hash, created_by, expires_at, max_uses)
     VALUES ($1, $2, $3, $4, $5)`,
    [groupId, tokenHash, userId, expiresAt, maxUses]
  );

  return {
    token: rawToken,
    expiresAt: expiresAt.toISOString(),
    maxUses,
  };
};

export const getInvitePreview = async (rawToken) => {
  const tokenHash = hashToken(rawToken);
  const result = await pool.query(
    `SELECT gi.id, gi.group_id, gi.expires_at, gi.max_uses, gi.uses_count,
            g.name AS group_name, u.name AS invited_by_name,
            (SELECT COUNT(*)::int FROM group_members gm WHERE gm.group_id = g.id) AS member_count
     FROM group_invites gi
     INNER JOIN groups g ON gi.group_id = g.id
     INNER JOIN users u ON gi.created_by = u.id
     WHERE gi.token_hash = $1`,
    [tokenHash]
  );

  if (result.rows.length === 0) {
    throw new AppError("Invite link is invalid", 404);
  }

  const inv = result.rows[0];
  if (new Date(inv.expires_at) < new Date()) {
    throw new AppError("Invite link has expired", 410);
  }
  if (inv.uses_count >= inv.max_uses) {
    throw new AppError("Invite link usage limit reached", 410);
  }

  return {
    groupId: inv.group_id,
    groupName: inv.group_name,
    invitedByName: inv.invited_by_name,
    memberCount: inv.member_count,
    expiresAt: inv.expires_at,
  };
};

export const acceptGroupInvite = async ({ token, userId }) => {
  const tokenHash = hashToken(token);
  const client = await pool.connect();
  let joinedGroupId = null;
  let alreadyMember = false;
  let userName = "A user";

  try {
    await client.query("BEGIN");

    const invRes = await client.query(
      `SELECT gi.id, gi.group_id, gi.expires_at, gi.max_uses, gi.uses_count, g.name AS group_name
       FROM group_invites gi
       INNER JOIN groups g ON gi.group_id = g.id
       WHERE gi.token_hash = $1
       FOR UPDATE`,
      [tokenHash]
    );

    if (invRes.rows.length === 0) {
      throw new AppError("Invite link is invalid", 404);
    }

    const inv = invRes.rows[0];
    joinedGroupId = inv.group_id;

    if (new Date(inv.expires_at) < new Date()) {
      throw new AppError("Invite link has expired", 410);
    }
    if (inv.uses_count >= inv.max_uses) {
      throw new AppError("Invite link usage limit reached", 410);
    }

    const existing = await client.query(
      "SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2",
      [inv.group_id, userId]
    );

    const userRes = await client.query("SELECT name FROM users WHERE id = $1", [userId]);
    if (userRes.rows[0]) userName = userRes.rows[0].name;

    if (existing.rows.length > 0) {
      alreadyMember = true;
    } else {
      await client.query(
        "INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'member')",
        [inv.group_id, userId]
      );
      await client.query(
        "UPDATE group_invites SET uses_count = uses_count + 1 WHERE id = $1",
        [inv.id]
      );
      await logActivity(client, {
        groupId: inv.group_id,
        actorId: userId,
        action: "MEMBER_JOINED_VIA_LINK",
        entityType: "member",
        entityId: userId,
        summary: `${userName} joined the group via invite link`,
      });
    }

    await client.query("COMMIT");

    if (!alreadyMember) {
      await postSystemMessage({
        groupId: joinedGroupId,
        actorId: userId,
        body: `${userName} joined the group via invite link`,
      });
      emitToGroup(joinedGroupId, "group_updated", { groupId: joinedGroupId });
    }

    return {
      groupId: joinedGroupId,
      groupName: inv.group_name,
      alreadyMember,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

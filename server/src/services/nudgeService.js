import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";
import { logActivity } from "./activityService.js";
import { postSystemMessage } from "./chatService.js";

const formatINR = (paise) => `₹${(paise / 100).toFixed(2)}`;

export const sendFriendlyNudge = async ({
  groupId,
  fromUserId,
  toUserId,
  amountPaise,
  customMessage = "",
}) => {
  if (fromUserId === toUserId) {
    throw new AppError("You cannot nudge yourself", 400);
  }

  const membersRes = await pool.query(
    `SELECT gm.user_id, u.name
     FROM group_members gm
     INNER JOIN users u ON gm.user_id = u.id
     WHERE gm.group_id = $1 AND gm.user_id = ANY($2::int[])`,
    [groupId, [fromUserId, toUserId]]
  );
  if (membersRes.rows.length !== 2) {
    throw new AppError("Both users must be group members", 400);
  }

  // Anti-spam cooldown: max 1 nudge per target user per group within 60 seconds
  const recentRes = await pool.query(
    `SELECT id FROM nudges
     WHERE group_id = $1 AND from_user_id = $2 AND to_user_id = $3
       AND created_at > CURRENT_TIMESTAMP - INTERVAL '60 seconds'`,
    [groupId, fromUserId, toUserId]
  );
  if (recentRes.rows.length > 0) {
    throw new AppError("Friendly nudge already sent recently. Please wait 1 minute.", 429);
  }

  const nameMap = new Map(membersRes.rows.map((r) => [r.user_id, r.name]));
  const fromName = nameMap.get(fromUserId) || "Friend";
  const toName = nameMap.get(toUserId) || "Member";

  const message =
    customMessage.trim() ||
    `Friendly reminder: ${toName}, please settle ${formatINR(amountPaise)} with ${fromName} whenever convenient!`;

  const insertRes = await pool.query(
    `INSERT INTO nudges (group_id, from_user_id, to_user_id, amount_paise, message)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, group_id, from_user_id, to_user_id, amount_paise, message, created_at`,
    [groupId, fromUserId, toUserId, amountPaise, message]
  );

  await logActivity(pool, {
    groupId,
    actorId: fromUserId,
    action: "NUDGE_SENT",
    entityType: "nudge",
    entityId: insertRes.rows[0].id,
    summary: message,
    metadata: { toUserId, amountPaise },
  });

  await postSystemMessage({
    groupId,
    actorId: fromUserId,
    body: message,
  });

  emitToGroup(groupId, "group_updated", { groupId });

  return insertRes.rows[0];
};

export const getGroupNudges = async (groupId) => {
  const result = await pool.query(
    `SELECT n.id, n.group_id, n.from_user_id, fu.name AS from_name,
            n.to_user_id, tu.name AS to_name, n.amount_paise, n.message, n.created_at
     FROM nudges n
     INNER JOIN users fu ON n.from_user_id = fu.id
     INNER JOIN users tu ON n.to_user_id = tu.id
     WHERE n.group_id = $1
     ORDER BY n.created_at DESC
     LIMIT 20`,
    [groupId]
  );
  return result.rows;
};

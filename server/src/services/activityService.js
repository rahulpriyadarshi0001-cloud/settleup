import pool from "../db/pool.js";

/**
 * Records an immutable audit entry inside activity_logs.
 * Accepts either a transaction client or default pool.
 */
export const logActivity = async (
  db,
  { groupId, actorId, action, entityType, entityId = null, summary, metadata = {} }
) => {
  await db.query(
    `INSERT INTO activity_logs (group_id, actor_id, action, entity_type, entity_id, summary, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [groupId, actorId, action, entityType, entityId, summary, JSON.stringify(metadata)]
  );
};

export const getGroupActivity = async (groupId, limit = 40) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 40, 1), 100);
  const result = await pool.query(
    `SELECT a.id, a.group_id, a.actor_id, u.name AS actor_name, a.action,
            a.entity_type, a.entity_id, a.summary, a.metadata, a.created_at
     FROM activity_logs a
     INNER JOIN users u ON a.actor_id = u.id
     WHERE a.group_id = $1
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT $2`,
    [groupId, safeLimit]
  );
  return result.rows;
};

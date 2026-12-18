import crypto from "node:crypto";
import pool from "../db/pool.js";
import AppError from "../utils/AppError.js";
import { emitToGroup } from "../socket/index.js";
import { logActivity } from "./activityService.js";
import { postSystemMessage } from "./chatService.js";

const formatINR = (paise) => `₹${(paise / 100).toFixed(2)}`;

export const buildUpiUri = ({ upiId, payeeName, amountPaise, note = "SettleUp Settlement" }) => {
  const params = new URLSearchParams({
    pa: upiId,
    pn: payeeName,
    am: (amountPaise / 100).toFixed(2),
    cu: "INR",
    tn: note,
  });
  return `upi://pay?${params.toString()}`;
};

export const getGroupPaymentOrders = async (groupId) => {
  const result = await pool.query(
    `SELECT po.id, po.group_id, po.from_user, fu.name AS from_name,
            po.to_user, tu.name AS to_name, tu.upi_id AS to_upi_id,
            po.amount_paise, po.provider, po.external_order_id, po.utr_ref,
            po.status, po.settlement_id, po.created_at, po.paid_at
     FROM payment_orders po
     INNER JOIN users fu ON po.from_user = fu.id
     INNER JOIN users tu ON po.to_user = tu.id
     WHERE po.group_id = $1
     ORDER BY po.created_at DESC, po.id DESC
     LIMIT 30`,
    [groupId]
  );
  return result.rows;
};

export const createPaymentOrder = async ({
  groupId,
  fromUser,
  toUser,
  amountPaise,
  provider,
  idempotencyKey = null,
}) => {
  if (fromUser === toUser) {
    throw new AppError("Cannot create a payment order to yourself", 400);
  }

  if (idempotencyKey) {
    const existing = await pool.query(
      "SELECT * FROM payment_orders WHERE idempotency_key = $1",
      [idempotencyKey]
    );
    if (existing.rows.length > 0) {
      const order = existing.rows[0];
      const payeeRes = await pool.query("SELECT name, upi_id FROM users WHERE id = $1", [order.to_user]);
      const payee = payeeRes.rows[0] || {};
      return {
        order,
        idempotentHit: true,
        upiUri:
          order.provider === "UPI_INTENT" && payee.upi_id
            ? buildUpiUri({
                upiId: payee.upi_id,
                payeeName: payee.name || "SettleUp",
                amountPaise: order.amount_paise,
              })
            : null,
      };
    }
  }

  const membersRes = await pool.query(
    `SELECT gm.user_id, u.name, u.upi_id
     FROM group_members gm
     INNER JOIN users u ON gm.user_id = u.id
     WHERE gm.group_id = $1 AND gm.user_id = ANY($2::int[])`,
    [groupId, [fromUser, toUser]]
  );
  if (membersRes.rows.length !== 2) {
    throw new AppError("Both payer and receiver must belong to this group", 400);
  }

  const toMember = membersRes.rows.find((m) => m.user_id === toUser);

  if (provider === "UPI_INTENT" && !toMember.upi_id) {
    throw new AppError(
      `${toMember.name} has not added a UPI ID in their profile yet`,
      400
    );
  }

  let externalOrderId = `order_demo_${crypto.randomBytes(8).toString("hex")}`;
  let gatewayMode = "sandbox";

  if (
    provider === "RAZORPAY" &&
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET
  ) {
    const authHeader = Buffer.from(
      `${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
    ).toString("base64");

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: `settleup_g${groupId}_${Date.now()}`,
        notes: { groupId: String(groupId), fromUser: String(fromUser), toUser: String(toUser) },
      }),
    });
    if (!rzpRes.ok) {
      throw new AppError("Failed to create Razorpay order", 502);
    }
    const rzpData = await rzpRes.json();
    externalOrderId = rzpData.id;
    gatewayMode = "live";
  } else if (provider === "UPI_INTENT") {
    externalOrderId = `upi_${crypto.randomBytes(8).toString("hex")}`;
  }

  const insertRes = await pool.query(
    `INSERT INTO payment_orders
      (group_id, from_user, to_user, amount_paise, provider, external_order_id, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [groupId, fromUser, toUser, amountPaise, provider, externalOrderId, idempotencyKey]
  );
  const order = insertRes.rows[0];

  const upiUri =
    provider === "UPI_INTENT"
      ? buildUpiUri({
          upiId: toMember.upi_id,
          payeeName: toMember.name,
          amountPaise,
          note: `SettleUp Group ${groupId}`,
        })
      : null;

  return {
    order,
    idempotentHit: false,
    gatewayMode,
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || null,
    upiUri,
  };
};

const markOrderPaidAndSettle = async ({ orderRow, utrRef, actorId }) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const lockedRes = await client.query(
      "SELECT * FROM payment_orders WHERE id = $1 FOR UPDATE",
      [orderRow.id]
    );
    const locked = lockedRes.rows[0];
    if (!locked) {
      throw new AppError("Payment order not found", 404);
    }

    if (locked.status === "PAID") {
      await client.query("COMMIT");
      return { order: locked, alreadyPaid: true };
    }

    const settlementRes = await client.query(
      `INSERT INTO settlements (group_id, from_user, to_user, amount_paise)
       VALUES ($1, $2, $3, $4)
       RETURNING id, group_id, from_user, to_user, amount_paise, settled_at`,
      [locked.group_id, locked.from_user, locked.to_user, locked.amount_paise]
    );
    const settlement = settlementRes.rows[0];

    const updatedOrderRes = await client.query(
      `UPDATE payment_orders
       SET status = 'PAID', utr_ref = COALESCE($1, utr_ref), settlement_id = $2, paid_at = CURRENT_TIMESTAMP
       WHERE id = $3
       RETURNING *`,
      [utrRef || null, settlement.id, locked.id]
    );

    const namesRes = await client.query(
      "SELECT id, name FROM users WHERE id = ANY($1::int[])",
      [[locked.from_user, locked.to_user]]
    );
    const nameMap = new Map(namesRes.rows.map((r) => [r.id, r.name]));
    const fromName = nameMap.get(locked.from_user) || "Member";
    const toName = nameMap.get(locked.to_user) || "Member";
    const summary = `${fromName} settled ${formatINR(locked.amount_paise)} with ${toName} via ${
      locked.provider === "RAZORPAY" ? "Razorpay" : "UPI"
    }${utrRef ? ` (Ref: ${utrRef})` : ""}`;

    await logActivity(client, {
      groupId: locked.group_id,
      actorId: actorId || locked.from_user,
      action: "SETTLED",
      entityType: "settlement",
      entityId: settlement.id,
      summary,
      metadata: {
        provider: locked.provider,
        externalOrderId: locked.external_order_id,
        utrRef: utrRef || null,
        amountPaise: locked.amount_paise,
      },
    });

    await client.query("COMMIT");

    await postSystemMessage({
      groupId: locked.group_id,
      actorId: actorId || locked.from_user,
      body: summary,
    });
    emitToGroup(locked.group_id, "group_updated", { groupId: locked.group_id });

    return { order: updatedOrderRes.rows[0], settlement, alreadyPaid: false };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

export const confirmUpiOrder = async ({ groupId, orderId, requesterId, utrRef }) => {
  const orderRes = await pool.query(
    "SELECT * FROM payment_orders WHERE id = $1 AND group_id = $2",
    [orderId, groupId]
  );
  if (orderRes.rows.length === 0) {
    throw new AppError("Payment order not found in this group", 404);
  }
  const orderRow = orderRes.rows[0];
  if (requesterId !== orderRow.from_user && requesterId !== orderRow.to_user) {
    throw new AppError("Only the sender or receiver can confirm this UPI payment", 403);
  }
  return markOrderPaidAndSettle({ orderRow, utrRef, actorId: requesterId });
};

export const verifyAndProcessRazorpayWebhook = async ({ rawBody, signature, payload }) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "settleup_dev_webhook_secret";
  if (!signature || !rawBody) {
    throw new AppError("Missing webhook signature", 401);
  }

  const expectedHex = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const sigBuf = Buffer.from(String(signature));
  const expectedBuf = Buffer.from(expectedHex);

  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new AppError("Invalid webhook signature", 401);
  }

  const event = payload?.event;
  if (event !== "payment.captured" && event !== "order.paid") {
    return { ignored: true, event };
  }

  const paymentEntity = payload?.payload?.payment?.entity || {};
  const orderEntity = payload?.payload?.order?.entity || {};
  const externalOrderId = paymentEntity.order_id || orderEntity.id;
  const utrRef = paymentEntity.acquirer_data?.upi_transaction_id || paymentEntity.id || null;

  if (!externalOrderId) {
    throw new AppError("Webhook payload missing external order_id", 400);
  }

  const orderRes = await pool.query(
    "SELECT * FROM payment_orders WHERE external_order_id = $1",
    [externalOrderId]
  );
  if (orderRes.rows.length === 0) {
    throw new AppError("Referenced payment order not found", 404);
  }

  return markOrderPaidAndSettle({
    orderRow: orderRes.rows[0],
    utrRef,
    actorId: orderRes.rows[0].from_user,
  });
};

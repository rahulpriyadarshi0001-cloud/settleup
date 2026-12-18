import "dotenv/config";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import app from "../src/app.js";
import pool from "../src/db/pool.js";

let server;
let baseUrl;
let tokenA;
let tokenB;
let userAId;
let userBId;
let groupId;

const uniqueTag = Date.now();
const emailA = `v3_qa_a_${uniqueTag}@settleup.test`;
const emailB = `v3_qa_b_${uniqueTag}@settleup.test`;
const password = "StrongPass123";

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

describe("SettleUp V2.3 + V2.4 + V2.5 Production Feature Suite", () => {
  before(async () => {
    const httpServer = http.createServer(app);
    await new Promise((resolve) => {
      server = httpServer.listen(0, () => resolve());
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "V3 Alice", email: emailA, password }),
    });
    const loginA = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: emailA, password }),
    });
    tokenA = loginA.body.data.token;
    userAId = loginA.body.data.user.id;

    await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "V3 Bob", email: emailB, password }),
    });
    const loginB = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: emailB, password }),
    });
    tokenB = loginB.body.data.token;
    userBId = loginB.body.data.user.id;

    const grp = await api("/api/groups", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ name: "V3 Euro Trip" }),
    });
    groupId = grp.body.data.group.id;

    await api(`/api/groups/${groupId}/members`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ email: emailB }),
    });
  });

  after(async () => {
    try {
      if (groupId) {
        await pool.query("DELETE FROM groups WHERE id = $1", [groupId]);
      }
      await pool.query("DELETE FROM users WHERE email = ANY($1::text[])", [[emailA, emailB]]);
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await pool.end();
    }
  });

  it("V2.3 Profile UPI: updates valid UPI handle and rejects malformed handle", async () => {
    const badRes = await api("/api/auth/me", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ upiId: "invalid-upi" }),
    });
    assert.equal(badRes.status, 400);

    const goodRes = await api("/api/auth/me", {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ upiId: "alice@okaxis" }),
    });
    assert.equal(goodRes.status, 200);
    assert.equal(goodRes.body.data.user.upi_id, "alice@okaxis");
  });

  it("V2.3/V2.5 Expense Categories, Idempotency Key & Multi-Currency FX conversion", async () => {
    const idemKey = `idem-${uniqueTag}-1`;
    const payload = {
      title: "Paris Cafe",
      category: "Food",
      currencyCode: "USD",
      amountPaise: 1000, // $10.00 -> converted cleanly to INR paise
      paidBy: userAId,
      splitType: "EQUAL",
      participantIds: [userAId, userBId],
    };

    const first = await api(`/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenA}`,
        "Idempotency-Key": idemKey,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(first.status, 201);
    assert.equal(first.body.data.expense.currency_code, "USD");
    assert.equal(first.body.data.expense.original_amount_paise, 1000);
    assert.ok(first.body.data.expense.amount_paise > 50000); // > ₹500 for $10

    // Retry with same Idempotency-Key must NOT create a duplicate
    const retry = await api(`/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenA}`,
        "Idempotency-Key": idemKey,
      },
      body: JSON.stringify(payload),
    });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.data.expense.id, first.body.data.expense.id);
  });

  it("V2.4 Receipt OCR Scanner: parses bill text & returns fallback cleanly", async () => {
    const scanRes = await api("/api/expenses/scan-receipt", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        rawTextHint: "Margherita Pizza 450\nIced Tea 120\nGST 28.50",
      }),
    });
    assert.equal(scanRes.status, 200);
    assert.equal(scanRes.body.data.source, "parsed_text");
    assert.equal(scanRes.body.data.items.length, 2);
    assert.equal(scanRes.body.data.taxPaise, 2850);
    assert.equal(scanRes.body.data.totalPaise, 59850);
  });

  it("V2.3 1-Tap UPI QR Order + Razorpay HMAC Webhook auto-settlement", async () => {
    // 1. Bob initiates a UPI Intent order to Alice (who added alice@okaxis)
    const upiRes = await api(`/api/groups/${groupId}/payments/create-order`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        toUser: userAId,
        amountPaise: 20000,
        provider: "UPI_INTENT",
      }),
    });
    assert.equal(upiRes.status, 201);
    assert.ok(upiRes.body.data.upiUri.startsWith("upi://pay?"));
    const upiOrderId = upiRes.body.data.order.id;

    const confirmRes = await api(`/api/groups/${groupId}/payments/${upiOrderId}/confirm-upi`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ utrRef: "UTR43219876" }),
    });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.body.data.order.status, "PAID");
    assert.ok(confirmRes.body.data.settlement.id);

    // 2. Bob creates a Razorpay Sandbox Order and verifies HMAC webhook auto-settles
    const rzpRes = await api(`/api/groups/${groupId}/payments/create-order`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        toUser: userAId,
        amountPaise: 15000,
        provider: "RAZORPAY",
      }),
    });
    assert.equal(rzpRes.status, 201);
    const extOrderId = rzpRes.body.data.order.external_order_id;

    const webhookBody = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_123",
            order_id: extOrderId,
            acquirer_data: { upi_transaction_id: "RZP999888" },
          },
        },
      },
    });

    // Forged signature rejected with 401
    const badHook = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "forged_signature",
      },
      body: webhookBody,
    });
    assert.equal(badHook.status, 401);

    // Valid HMAC-SHA256 signature accepted and inserts settlement
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "settleup_dev_webhook_secret";
    const validSig = crypto.createHmac("sha256", secret).update(webhookBody).digest("hex");

    const goodHook = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": validSig,
      },
      body: webhookBody,
    });
    assert.equal(goodHook.status, 200);
    const goodData = await goodHook.json();
    assert.equal(goodData.data.order.status, "PAID");
    assert.ok(goodData.data.settlement.id);
  });

  it("V2.4/V2.5 Analytics, CSV Export, Friendly Nudge & Recurring Bills", async () => {
    // 1. Friendly Nudge + cooldown check
    const nudge1 = await api(`/api/groups/${groupId}/nudges`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ toUserId: userBId, amountPaise: 10000 }),
    });
    assert.equal(nudge1.status, 201);

    const nudgeSpam = await api(`/api/groups/${groupId}/nudges`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ toUserId: userBId, amountPaise: 10000 }),
    });
    assert.equal(nudgeSpam.status, 429);

    // 2. Recurring Monthly Bill with immediate run
    const recRes = await api(`/api/groups/${groupId}/recurring`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: "Monthly Wi-Fi",
        category: "Utilities",
        amountPaise: 100000,
        splitType: "EQUAL",
        participantIds: [userAId, userBId],
        interval: "MONTHLY",
        startNow: true,
      }),
    });
    assert.equal(recRes.status, 201);
    const recId = recRes.body.data.rule.id;

    // Toggle & delete recurring rule
    const togRes = await api(`/api/groups/${groupId}/recurring/${recId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal(togRes.status, 200);
    assert.equal(togRes.body.data.rule.is_active, false);

    // 3. Analytics & CSV export reflect active bills (Paris Cafe + Monthly Wi-Fi)
    const anaRes = await api(`/api/groups/${groupId}/analytics`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(anaRes.status, 200);
    assert.equal(anaRes.body.data.totalExpenses, 2);
    assert.ok(anaRes.body.data.byCategory.some((c) => c.category === "Utilities"));

    const csvRes = await api(`/api/groups/${groupId}/expenses/export`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.body.includes("Paris Cafe"));
    assert.ok(csvRes.body.includes("Monthly Wi-Fi"));
  });
});

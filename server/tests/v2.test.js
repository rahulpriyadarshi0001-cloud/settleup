import "dotenv/config";
import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { io as socketClient } from "../../client/node_modules/socket.io-client/build/esm/index.js";
import app from "../src/app.js";
import pool from "../src/db/pool.js";
import { initSocket } from "../src/socket/index.js";

let server;
let baseUrl;
let tokenA;
let tokenB;
let userAId;
let userBId;
let groupId;
let expenseId;
let inviteToken;
let resetToken;

const uniqueTag = Date.now();
const emailA = `v2_qa_a_${uniqueTag}@settleup.test`;
const emailB = `v2_qa_b_${uniqueTag}@settleup.test`;
const passwordA = "StrongPass123";
const newPasswordA = "UpdatedPass456";

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

describe("SettleUp V2.1 + V2.2 API & Realtime Suite", () => {
  before(async () => {
    const httpServer = http.createServer(app);
    initSocket(httpServer);
    await new Promise((resolve) => {
      server = httpServer.listen(0, () => resolve());
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const regA = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "V2 Alice", email: emailA, password: passwordA }),
    });
    assert.equal(regA.status, 201);

    const loginA = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: emailA, password: passwordA }),
    });
    assert.equal(loginA.status, 200);
    tokenA = loginA.body.data.token;
    userAId = loginA.body.data.user.id;

    const regB = await api("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name: "V2 Bob", email: emailB, password: passwordA }),
    });
    assert.equal(regB.status, 201);

    const loginB = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: emailB, password: passwordA }),
    });
    assert.equal(loginB.status, 200);
    tokenB = loginB.body.data.token;
    userBId = loginB.body.data.user.id;

    const grp = await api("/api/groups", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ name: "V2 Goa Squad" }),
    });
    assert.equal(grp.status, 201);
    groupId = grp.body.data.group.id;
  });

  after(async () => {
    try {
      if (userAId || userBId) {
        await pool.query("DELETE FROM support_tickets WHERE user_id = ANY($1::int[])", [
          [userAId, userBId].filter(Boolean),
        ]);
      }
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

  it("V2.1 Invite Links: creates invite, previews publicly, and joins group cleanly", async () => {
    const createRes = await api(`/api/groups/${groupId}/invites`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(createRes.status, 201);
    inviteToken = createRes.body.data.invite.token;
    assert.ok(inviteToken);

    const previewRes = await api(`/api/invites/${inviteToken}`);
    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.body.data.invite.groupName, "V2 Goa Squad");

    const joinRes = await api(`/api/invites/${inviteToken}/join`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.body.data.groupId, groupId);
    assert.equal(joinRes.body.data.alreadyMember, false);

    // Second join is idempotent
    const rejoinRes = await api(`/api/invites/${inviteToken}/join`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(rejoinRes.status, 200);
    assert.equal(rejoinRes.body.data.alreadyMember, true);
  });

  it("V2.1 Edit Expense + Audit Trail + Soft Delete recalculation", async () => {
    // 1. Alice adds ₹1000 Equal expense
    const addRes = await api(`/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: "Dinner",
        amountPaise: 100000,
        paidBy: userAId,
        splitType: "EQUAL",
        participantIds: [userAId, userBId],
      }),
    });
    assert.equal(addRes.status, 201);
    expenseId = addRes.body.data.expense.id;

    // 2. Non-payer non-creator Bob cannot edit Alice's expense -> 403
    const badEdit = await api(`/api/expenses/${expenseId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        title: "Hacked Dinner",
        amountPaise: 50000,
        paidBy: userAId,
        splitType: "EQUAL",
        participantIds: [userAId, userBId],
      }),
    });
    assert.equal(badEdit.status, 403);

    // 3. Alice edits Dinner to ₹1200
    const editRes = await api(`/api/expenses/${expenseId}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: "Seafood Dinner",
        amountPaise: 120000,
        paidBy: userAId,
        splitType: "EQUAL",
        participantIds: [userAId, userBId],
      }),
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.body.data.expense.amount_paise, 120000);

    // Balance reflects updated ₹1200 split (Bob owes ₹600 = -60000 paise)
    const balAfterEdit = await api(`/api/groups/${groupId}/balances`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(balAfterEdit.status, 200);
    const bobBal = balAfterEdit.body.data.balances.find((b) => b.userId === userBId);
    assert.equal(bobBal.netPaise, -60000);

    // 4. Activity log contains MEMBER_JOINED, EXPENSE_ADDED, EXPENSE_EDITED
    const actRes = await api(`/api/groups/${groupId}/activity`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(actRes.status, 200);
    const actions = actRes.body.data.activities.map((a) => a.action);
    assert.ok(actions.includes("EXPENSE_ADDED"));
    assert.ok(actions.includes("EXPENSE_EDITED"));

    // 5. Soft delete removes expense from list & balances, while row stays in DB with deleted_at
    const delRes = await api(`/api/expenses/${expenseId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delRes.status, 200);

    const listAfterDel = await api(`/api/groups/${groupId}/expenses`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(listAfterDel.body.data.expenses.length, 0);

    const balAfterDel = await api(`/api/groups/${groupId}/balances`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const bobAfterDel = balAfterDel.body.data.balances.find((b) => b.userId === userBId);
    assert.equal(bobAfterDel.netPaise, 0);

    const dbRow = await pool.query("SELECT deleted_at FROM expenses WHERE id = $1", [expenseId]);
    assert.ok(dbRow.rows[0].deleted_at !== null);
  });

  it("V2.2 Interactive Chat + Quoted Expense Reply + Live Socket.io broadcast", async () => {
    // Re-add an active expense so we can quote it in chat
    const expRes = await api(`/api/groups/${groupId}/expenses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: "Scooter Rental",
        amountPaise: 80000,
        paidBy: userAId,
        splitType: "EQUAL",
        participantIds: [userAId, userBId],
      }),
    });
    assert.equal(expRes.status, 201);
    const scooterExpId = expRes.body.data.expense.id;

    // Connect Bob's socket and join room
    const socket = socketClient(baseUrl, {
      auth: { token: tokenB },
      transports: ["websocket"],
    });

    await new Promise((resolve, reject) => {
      socket.on("connect", () => {
        socket.emit("join_group", groupId, (ack) => {
          if (ack?.ok) resolve();
          else reject(new Error(ack?.message || "join failed"));
        });
      });
      socket.on("connect_error", reject);
    });

    const receivedPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Timed out waiting for socket new_message")), 5000);
      socket.on("new_message", (msg) => {
        if (msg.message_type === "TEXT") {
          clearTimeout(timer);
          resolve(msg);
        }
      });
    });

    const postMsg = await api(`/api/groups/${groupId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        body: "Scooter bill includes full tank petrol!",
        replyToExpenseId: scooterExpId,
      }),
    });
    assert.equal(postMsg.status, 201);

    const liveMsg = await receivedPromise;
    assert.equal(liveMsg.body, "Scooter bill includes full tank petrol!");
    assert.equal(liveMsg.reply_to_expense_id, scooterExpId);
    assert.equal(liveMsg.reply_expense_title, "Scooter Rental");

    socket.disconnect();

    const historyRes = await api(`/api/groups/${groupId}/messages`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(historyRes.status, 200);
    assert.ok(historyRes.body.data.messages.some((m) => m.message_type === "SYSTEM"));
    assert.ok(historyRes.body.data.messages.some((m) => m.message_type === "TEXT"));
  });

  it("V2.2 Support Tickets: creates and lists user support tickets", async () => {
    const createRes = await api("/api/support/tickets", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        category: "EXPENSE_DISPUTE",
        subject: "Checking Goa Scooter split",
        message: "Testing that support tickets save properly in PostgreSQL.",
      }),
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.ticket.status, "OPEN");

    const listRes = await api("/api/support/tickets", {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.tickets.length, 1);
  });

  it("V2.1 Forgot & Reset Password: issues one-time token and updates login password", async () => {
    const forgotRes = await api("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email: emailA }),
    });
    assert.equal(forgotRes.status, 200);
    resetToken = forgotRes.body.data.devResetToken;
    assert.ok(resetToken);

    const resetRes = await api("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token: resetToken, password: newPasswordA }),
    });
    assert.equal(resetRes.status, 200);

    // Token cannot be reused
    const reuseRes = await api("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token: resetToken, password: "AnotherPassword99" }),
    });
    assert.equal(reuseRes.status, 400);

    // Login succeeds with new password
    const loginRes = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: emailA, password: newPasswordA }),
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.body.data.token);
  });
});

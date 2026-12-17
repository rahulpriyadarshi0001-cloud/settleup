import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import app from "../src/app.js";
import pool from "../src/db/pool.js";
import { computeExpenseSplits } from "../src/utils/splitCalculator.js";
import { simplifyDebts } from "../src/utils/debtSimplifier.js";

describe("Split Calculator Unit Tests", () => {
  it("handles 3-way ₹100 equal split without losing paise", () => {
    const splits = computeExpenseSplits({
      amountPaise: 10000,
      splitType: "EQUAL",
      participantIds: [1, 2, 3],
    });
    assert.deepEqual(
      splits.map((s) => s.owedPaise),
      [3334, 3333, 3333]
    );
  });

  it("handles ₹0.01 (1 paisa) split across 2 people cleanly", () => {
    const splits = computeExpenseSplits({
      amountPaise: 1,
      splitType: "EQUAL",
      participantIds: [1, 2],
    });
    assert.deepEqual(
      splits.map((s) => s.owedPaise),
      [1, 0]
    );
  });

  it("rejects mismatched EXACT and PERCENT totals", () => {
    assert.throws(
      () =>
        computeExpenseSplits({
          amountPaise: 5000,
          splitType: "EXACT",
          splits: [
            { userId: 1, owedPaise: 2000 },
            { userId: 2, owedPaise: 2000 },
          ],
        }),
      /must equal total amount/
    );

    assert.throws(
      () =>
        computeExpenseSplits({
          amountPaise: 5000,
          splitType: "PERCENT",
          splits: [
            { userId: 1, percent: 60 },
            { userId: 2, percent: 30 },
          ],
        }),
      /100%/
    );
  });
});

describe("Debt Simplifier Unit Tests", () => {
  it("simplifies A->B->C chain into a single A->C transfer", () => {
    // A owes B 1000, B owes C 1000 => Net: A=-1000, B=0, C=+1000
    const txs = simplifyDebts([
      { userId: 1, name: "A", netPaise: -1000 },
      { userId: 2, name: "B", netPaise: 0 },
      { userId: 3, name: "C", netPaise: 1000 },
    ]);
    assert.equal(txs.length, 1);
    assert.deepEqual(txs[0], {
      fromUserId: 1,
      fromName: "A",
      toUserId: 3,
      toName: "C",
      amountPaise: 1000,
    });
  });

  it("returns empty array when everyone is settled", () => {
    const txs = simplifyDebts([
      { userId: 1, name: "A", netPaise: 0 },
      { userId: 2, name: "B", netPaise: 0 },
    ]);
    assert.deepEqual(txs, []);
  });
});

describe("SettleUp End-to-End API Integration Tests", () => {
  let server;
  let baseUrl;
  let token1;
  let token2;
  let user1;
  let user2;
  let testGroupId;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const unique = Date.now();
    const u1Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "QA User One",
        email: `qa1_${unique}@example.com`,
        password: "password123",
      }),
    });
    assert.equal(u1Res.status, 201);
    user1 = (await u1Res.json()).data.user;

    const u2Res = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "QA User Two",
        email: `qa2_${unique}@example.com`,
        password: "password123",
      }),
    });
    assert.equal(u2Res.status, 201);
    user2 = (await u2Res.json()).data.user;

    const l1 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: user1.email, password: "password123" }),
    });
    token1 = (await l1.json()).data.token;

    const l2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: user2.email, password: "password123" }),
    });
    token2 = (await l2.json()).data.token;
  });

  after(async () => {
    if (testGroupId) {
      await pool.query("DELETE FROM groups WHERE id = $1", [testGroupId]);
    }
    if (user1?.id) await pool.query("DELETE FROM users WHERE id = $1", [user1.id]);
    if (user2?.id) await pool.query("DELETE FROM users WHERE id = $1", [user2.id]);
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it("checks health, auth failures, group IDOR protection, expenses, balances & settlements", async () => {
    // 1. Health check
    const health = await fetch(`${baseUrl}/api/health`);
    assert.equal(health.status, 200);

    // 2. Unauthorized /auth/me -> 401
    const unauth = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauth.status, 401);

    // 3. Create group as User 1 -> 201
    const grpRes = await fetch(`${baseUrl}/api/groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ name: "QA Isolated Trip" }),
    });
    assert.equal(grpRes.status, 201);
    testGroupId = (await grpRes.json()).data.group.id;

    // 4. IDOR: User 2 cannot access User 1's private group -> 403
    const idorRes = await fetch(`${baseUrl}/api/groups/${testGroupId}`, {
      headers: { Authorization: `Bearer ${token2}` },
    });
    assert.equal(idorRes.status, 403);

    // 5. Add User 2 to group -> 201
    const addMem = await fetch(`${baseUrl}/api/groups/${testGroupId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ email: user2.email }),
    });
    assert.equal(addMem.status, 201);

    // 6. Add Equal expense (10000 paise paid by User 1, split equally) -> 201
    const expRes = await fetch(`${baseUrl}/api/groups/${testGroupId}/expenses`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token1}` },
      body: JSON.stringify({
        title: "QA Dinner",
        amountPaise: 10000,
        splitType: "EQUAL",
        participantIds: [user1.id, user2.id],
      }),
    });
    assert.equal(expRes.status, 201);
    const expId = (await expRes.json()).data.expense.id;

    // 7. Check simplified balances: User 2 owes User 1 5000 paise
    const bal1 = await fetch(`${baseUrl}/api/groups/${testGroupId}/balances`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    assert.equal(bal1.status, 200);
    const bal1Json = await bal1.json();
    assert.equal(bal1Json.data.simplifiedDebts.length, 1);
    assert.equal(bal1Json.data.simplifiedDebts[0].fromUserId, user2.id);
    assert.equal(bal1Json.data.simplifiedDebts[0].toUserId, user1.id);
    assert.equal(bal1Json.data.simplifiedDebts[0].amountPaise, 5000);

    // 8. Reject self-settlement -> 400
    const selfSettle = await fetch(`${baseUrl}/api/groups/${testGroupId}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token1}` },
      body: JSON.stringify({ fromUser: user1.id, toUser: user1.id, amountPaise: 5000 }),
    });
    assert.equal(selfSettle.status, 400);

    // 9. Record valid settlement (User 2 pays User 1 5000) -> 201, then simplifiedDebts becomes empty!
    const settleRes = await fetch(`${baseUrl}/api/groups/${testGroupId}/settlements`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token2}` },
      body: JSON.stringify({ toUser: user1.id, amountPaise: 5000 }),
    });
    assert.equal(settleRes.status, 201);

    const bal2 = await fetch(`${baseUrl}/api/groups/${testGroupId}/balances`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const bal2Json = await bal2.json();
    assert.equal(bal2Json.data.simplifiedDebts.length, 0);

    // 10. User 2 cannot delete User 1's expense -> 403; User 1 can -> 200
    const delForbidden = await fetch(`${baseUrl}/api/expenses/${expId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token2}` },
    });
    assert.equal(delForbidden.status, 403);

    const delOk = await fetch(`${baseUrl}/api/expenses/${expId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token1}` },
    });
    assert.equal(delOk.status, 200);
  });
});

# SettleUp — Group Expense Splitter & Debt Simplification Engine

A full-stack group expense management and debt-settlement web application built with **React (Vite + Tailwind CSS)**, **Node.js + Express**, and **PostgreSQL (Neon)**—engineered with financial precision (integer-paise ledger), ACID SQL transactions, IDOR-safe authorization, and a greedy minimum-cash-flow debt simplifier.

---

## Architecture Overview

```text
[React 19 + Vite + Tailwind CSS]   (client/)
        │  HTTPS + JSON + Bearer JWT
        ▼
[Express Middleware Pipeline]      (server/src/middlewares/)
   ├── helmet() + cors() + express-rate-limit + 16KB JSON cap
   ├── requestLogger
   ├── authenticate (JWT verification -> req.user)
   ├── requireGroupMember (IDOR guard -> 403)
   └── validate(Zod schema -> field-level 400)
        │
        ▼
[Controllers -> Services -> Utils] (server/src/)
   ├── Split Engine (EQUAL / EXACT / PERCENT in integer paise)
   ├── Greedy Debt Simplifier (O(N log N) cash-flow minimization)
   └── Global AppError + 4-arg errorHandler (hides stack in prod)
        │
        ▼
[PostgreSQL (Neon) via pg.Pool]    (server/src/db/schema.sql)
   └── users | groups | group_members | expenses | expense_splits | settlements
```

---

## Key Engineering Highlights
- **Zero Floating-Point Drift:** All currency values are stored and computed in **integer paise** (`₹100.50` = `10050`), with deterministic remainder distribution for indivisible splits (`₹100 / 3 = [3334, 3333, 3333]`) and basis-point (`100% = 10000 bps`) percentage math.
- **ACID Transactions:** Multi-row operations (group creation, expense + `UNNEST` batch `expense_splits`) run inside `BEGIN / COMMIT / ROLLBACK` using a dedicated `pool.connect()` client.
- **Defense Against IDOR & Injection:** Every group/expense route verifies membership in `group_members`, deletes are restricted to payer or group creator, and all SQL uses parameterized queries (`$1, $2`).
- **Debt Simplification Engine:** Aggregates net balances (`paid - owed + settlementsPaid - settlementsReceived`) and greedily matches largest debtor with largest creditor to minimize settlement transfers.

---

## Database Schema (6 Relational Tables)

| Table | Purpose | Key Constraints |
| :--- | :--- | :--- |
| `users` | Registered accounts | `id PK`, `email UNIQUE`, `password_hash` (bcrypt) |
| `groups` | Shared expense groups | `id PK`, `created_by -> users(id)` |
| `group_members` | Many-to-Many membership | `PRIMARY KEY (group_id, user_id)`, `role CHECK` |
| `expenses` | Group bills | `amount_paise CHECK (> 0)`, `split_type CHECK` |
| `expense_splits` | Per-user owed shares | `owed_paise CHECK (>= 0)`, `UNIQUE (expense_id, user_id)`, `ON DELETE CASCADE` |
| `settlements` | Repayment ledger | `amount_paise CHECK (> 0)`, `CHECK (from_user <> to_user)` |

---

## REST API Endpoints

### Auth
| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server health check |
| `POST` | `/api/auth/register` | Public | Register user (`bcrypt` + `409` conflict check) |
| `POST` | `/api/auth/login` | Public | Authenticate & issue JWT (`401` anti-enumeration) |
| `GET` | `/api/auth/me` | Bearer JWT | Fetch current user profile |

### Groups, Expenses & Settlements
| Method | Endpoint | Guard | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/groups` | JWT | Transactional group + admin member creation |
| `GET` | `/api/groups` | JWT | List user's groups with member count & net balance |
| `GET` | `/api/groups/:id` | Group Member | Group metadata + member list |
| `POST` | `/api/groups/:id/members` | Group Member | Invite registered user by email (`404` / `409`) |
| `POST` | `/api/groups/:id/expenses` | Group Member | Atomic `EQUAL` / `EXACT` / `PERCENT` expense creation |
| `GET` | `/api/groups/:id/expenses` | Group Member | Paginated expenses with payer & split details |
| `DELETE` | `/api/expenses/:expenseId` | Payer or Creator | Delete expense (`ON DELETE CASCADE` splits) |
| `GET` | `/api/groups/:id/balances` | Group Member | Net balances, simplified payment plan & history |
| `POST` | `/api/groups/:id/settlements` | Group Member | Record repayment (`fromUser <> toUser`) |

---

## Local Setup

### 1. Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env   # Fill in DATABASE_URL and JWT_SECRET
# Run server/src/db/schema.sql in your PostgreSQL / Neon SQL Editor
npm run dev            # Starts Express on http://localhost:5000
npm test               # Runs unit + end-to-end integration tests
```

### 2. Frontend (`client/`)
```bash
cd client
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:5000
npm run dev            # Starts Vite on http://localhost:5173
```

---

## Cloud Deployment Guide (Neon + Render + Vercel)
1. **Database (Neon):** Run `server/src/db/schema.sql` in Neon SQL Editor and copy the `DATABASE_URL`.
2. **Backend (Render):** Connect repo, set root directory to `server` (or use `render.yaml`), add `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN=7d`, and `CLIENT_URL=<your-vercel-url>`.
3. **Frontend (Vercel):** Connect repo, set root directory to `client`, add `VITE_API_URL=<your-render-url>`, and deploy (`client/vercel.json` handles SPA routing).

---

## Resume Bullet Points (Ready to Copy)
- **Built SettleUp**, a full-stack group expense splitter & debt-settlement platform (**React, Tailwind CSS, Node.js/Express, PostgreSQL**) supporting Equal, Exact, and Percentage splits with zero floating-point rounding drift using integer-paise arithmetic.
- **Engineered a greedy minimum-cash-flow algorithm** (`O(N log N)`) and atomic multi-table PostgreSQL transactions (`BEGIN/COMMIT/ROLLBACK` + `UNNEST` batch inserts), backed by automated `node:test` integration tests.
- **Secured REST APIs** with stateless JWT authentication, `bcrypt` salted hashing, Zod discriminated-union validation, `helmet`/CORS/rate-limiting, and group-membership authorization middleware preventing IDOR attacks.

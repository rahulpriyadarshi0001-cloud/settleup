-- V2.3 + V2.4 + V2.5 Migration: UPI/Razorpay Payments, Receipts, Idempotency,
-- Categories, Multi-Currency FX, Recurring Bills & Friendly Nudges

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS upi_id TEXT;

ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'General',
  ADD COLUMN IF NOT EXISTS receipt_url TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS currency_code TEXT NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS original_amount_paise INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'expenses_idempotency_key_unique'
  ) THEN
    ALTER TABLE expenses ADD CONSTRAINT expenses_idempotency_key_unique UNIQUE (idempotency_key);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS payment_orders (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  from_user INTEGER NOT NULL REFERENCES users(id),
  to_user INTEGER NOT NULL REFERENCES users(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  provider TEXT NOT NULL CHECK (provider IN ('UPI_INTENT', 'RAZORPAY')),
  external_order_id TEXT UNIQUE,
  utr_ref TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'FAILED')),
  idempotency_key TEXT UNIQUE,
  settlement_id INTEGER REFERENCES settlements(id) ON DELETE SET NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  paid_at TIMESTAMP,
  CHECK (from_user <> to_user)
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_group
  ON payment_orders(group_id, created_at DESC);

CREATE TABLE IF NOT EXISTS recurring_expenses (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  paid_by INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Utilities',
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  split_type TEXT NOT NULL CHECK (split_type IN ('EQUAL', 'EXACT', 'PERCENT')),
  split_config_json JSONB NOT NULL,
  interval TEXT NOT NULL CHECK (interval IN ('WEEKLY', 'MONTHLY')),
  next_run_at TIMESTAMP NOT NULL,
  last_run_at TIMESTAMP,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_recurring_expenses_due
  ON recurring_expenses(is_active, next_run_at);

CREATE TABLE IF NOT EXISTS nudges (
  id SERIAL PRIMARY KEY,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  from_user_id INTEGER NOT NULL REFERENCES users(id),
  to_user_id INTEGER NOT NULL REFERENCES users(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CHECK (from_user_id <> to_user_id)
);

CREATE INDEX IF NOT EXISTS idx_nudges_group_recent
  ON nudges(group_id, to_user_id, created_at DESC);

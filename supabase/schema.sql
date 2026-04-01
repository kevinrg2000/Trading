-- ═══════════════════════════════════════════════════════════
--  BotWOW — Supabase Schema
--  Paste this into: Supabase Dashboard → SQL Editor → Run
-- ═══════════════════════════════════════════════════════════

-- ─── Trades ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS trades (
  id           TEXT        PRIMARY KEY,
  symbol       TEXT        NOT NULL,
  direction    TEXT        NOT NULL CHECK (direction IN ('BUY', 'SELL')),
  entry_price  NUMERIC     NOT NULL,
  exit_price   NUMERIC,
  amount       NUMERIC     NOT NULL,
  cost_usdt    NUMERIC     NOT NULL,
  sl_price     NUMERIC     NOT NULL,
  tp_price     NUMERIC     NOT NULL,
  status       TEXT        NOT NULL DEFAULT 'open'
                           CHECK (status IN ('open', 'closed', 'cancelled')),
  opened_at    BIGINT      NOT NULL,   -- unix ms
  closed_at    BIGINT,
  pnl_usdt     NUMERIC,
  pnl_pct      NUMERIC,
  close_reason TEXT        CHECK (close_reason IN ('take_profit','stop_loss','manual','circuit_breaker')),
  indicators   JSONB       NOT NULL,
  regime       TEXT        NOT NULL CHECK (regime IN ('trend', 'range', 'unknown'))
);

CREATE INDEX IF NOT EXISTS idx_trades_status    ON trades (status);
CREATE INDEX IF NOT EXISTS idx_trades_closed_at ON trades (closed_at DESC);
CREATE INDEX IF NOT EXISTS idx_trades_symbol    ON trades (symbol);

-- ─── Adaptive Thresholds (single-row config) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS thresholds (
  id                    INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  rsi_oversold          NUMERIC  NOT NULL DEFAULT 30,
  rsi_overbought        NUMERIC  NOT NULL DEFAULT 70,
  macd_confirm_required BOOLEAN  NOT NULL DEFAULT false,
  bb_bounce_confirm     BOOLEAN  NOT NULL DEFAULT false,
  min_confidence        NUMERIC  NOT NULL DEFAULT 0.55,
  updated_at            BIGINT   NOT NULL   -- unix ms
);

-- Seed the single thresholds row
INSERT INTO thresholds (id, rsi_oversold, rsi_overbought, macd_confirm_required,
                        bb_bounce_confirm, min_confidence, updated_at)
VALUES (1, 30, 70, false, false, 0.55, EXTRACT(EPOCH FROM now()) * 1000)
ON CONFLICT (id) DO NOTHING;

-- ─── Migration: add high_water_mark (run if table already exists) ────────────
ALTER TABLE trades ADD COLUMN IF NOT EXISTS high_water_mark NUMERIC;

-- Backfill existing open trades so the bot can resume trailing correctly
UPDATE trades SET high_water_mark = entry_price
WHERE high_water_mark IS NULL;

-- ─── Row Level Security ───────────────────────────────────────────────────────
-- The bot uses the service role key so RLS is bypassed automatically.
-- Enable RLS anyway as a safety net for anon/user access.
ALTER TABLE trades     ENABLE ROW LEVEL SECURITY;
ALTER TABLE thresholds ENABLE ROW LEVEL SECURITY;

-- No public access (only service role can read/write)
-- If you want to expose data to a dashboard user, add policies here.

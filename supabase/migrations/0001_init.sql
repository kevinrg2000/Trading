create extension if not exists pgcrypto;

create type bot_mode as enum ('paper','live');
create type bot_status as enum ('idle','running','stopped','error');
create type side_t as enum ('BUY','SELL');
create type order_status_t as enum ('new','partially_filled','filled','cancelled','rejected');

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists bots (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references profiles(id) on delete cascade,
  name text not null,
  mode bot_mode not null default 'paper',
  status bot_status not null default 'idle',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists bot_runs (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status bot_status not null default 'running',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists exchange_connections (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  exchange text not null,
  is_testnet boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists watched_symbols (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  symbol text not null,
  interval text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bot_id, symbol, interval)
);
create table if not exists klines (
  id bigserial primary key,
  symbol text not null,
  interval text not null,
  open_time timestamptz not null,
  close_time timestamptz not null,
  open numeric not null,
  high numeric not null,
  low numeric not null,
  close numeric not null,
  volume numeric not null,
  created_at timestamptz not null default now()
);
create table if not exists trades_stream (
  id bigserial primary key,
  symbol text not null,
  price numeric,
  quantity numeric,
  raw jsonb,
  trade_time timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists orderbook_snapshots (
  id bigserial primary key,
  symbol text not null,
  bid_notional numeric not null,
  ask_notional numeric not null,
  ts timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table if not exists sentiment_signals (
  id bigserial primary key,
  symbol text not null,
  source text not null,
  score numeric not null check (score between -1 and 1),
  created_at timestamptz not null default now()
);
create table if not exists onchain_signals (
  id bigserial primary key,
  symbol text not null,
  source text not null,
  score numeric not null check (score between -1 and 1),
  created_at timestamptz not null default now()
);
create table if not exists strategy_configs (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  strategy_name text not null,
  enabled boolean not null default true,
  params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bot_id, strategy_name)
);
create table if not exists strategy_allocations (
  id bigserial primary key,
  bot_run_id uuid not null references bot_runs(id) on delete cascade,
  strategy_name text not null,
  weight numeric not null check (weight >= 0 and weight <= 1),
  created_at timestamptz not null default now()
);
create table if not exists positions (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  symbol text not null,
  side side_t not null,
  qty numeric not null,
  entry_price numeric not null,
  status text not null default 'open',
  unrealized_pnl numeric not null default 0,
  realized_pnl numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bot_id, symbol, side, status)
);
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  symbol text not null,
  side side_t not null,
  order_type text not null,
  qty numeric not null,
  price numeric,
  status order_status_t not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists fills (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  fill_price numeric not null,
  fill_qty numeric not null,
  fee numeric not null,
  created_at timestamptz not null default now()
);
create table if not exists risk_events (
  id bigserial primary key,
  bot_run_id uuid,
  event_type text not null,
  severity text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists bot_events (
  id bigserial primary key,
  bot_run_id uuid,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists backtest_runs (
  id uuid primary key default gen_random_uuid(),
  strategy_name text not null,
  symbol text not null,
  config jsonb not null default '{}'::jsonb,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists backtest_results (
  id bigserial primary key,
  backtest_run_id uuid not null references backtest_runs(id) on delete cascade,
  total_return numeric not null,
  max_drawdown numeric not null,
  win_rate numeric not null,
  sharpe numeric not null,
  equity_curve jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists backtest_trades (
  id bigserial primary key,
  backtest_run_id uuid not null references backtest_runs(id) on delete cascade,
  symbol text not null,
  side side_t not null,
  entry_price numeric not null,
  exit_price numeric not null,
  qty numeric not null,
  pnl numeric not null,
  opened_at timestamptz not null,
  closed_at timestamptz not null
);
create table if not exists daily_performance (
  id bigserial primary key,
  bot_id uuid not null references bots(id) on delete cascade,
  day date not null,
  pnl numeric not null,
  drawdown numeric not null,
  created_at timestamptz not null default now(),
  unique (bot_id, day)
);
create table if not exists system_logs (
  id bigserial primary key,
  level text not null,
  message text not null,
  context jsonb,
  created_at timestamptz not null default now()
);

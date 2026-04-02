create extension if not exists "uuid-ossp";

create type trade_side as enum ('buy','sell');
create type bot_status as enum ('idle','running','stopped','error');
create type position_status as enum ('open','closed');
create type order_status as enum ('new','partially_filled','filled','cancelled','rejected');
create type signal_action as enum ('buy','sell','hold');

create table if not exists profiles (
  id uuid primary key default auth.uid(),
  email text unique,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists bots (
  id uuid primary key default uuid_generate_v4(),
  owner_id uuid references profiles(id),
  name text not null,
  status bot_status not null default 'idle',
  mode text not null default 'paper' check (mode in ('paper','live')),
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists bot_runs (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  status bot_status not null default 'running',
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists exchange_connections (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  exchange text not null default 'binance',
  is_sandbox boolean not null default true,
  ws_connected boolean not null default false,
  rest_healthy boolean not null default false,
  last_heartbeat timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists watched_symbols (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  symbol text not null,
  interval text not null default '1m',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(bot_id, symbol, interval)
);

create table if not exists klines (
  id bigserial primary key,
  symbol text not null,
  interval text not null,
  open_time bigint not null,
  close_time bigint not null,
  open numeric not null,
  high numeric not null,
  low numeric not null,
  close numeric not null,
  volume numeric not null,
  is_closed boolean not null,
  source text not null default 'binance_ws',
  created_at timestamptz not null default now(),
  unique(symbol, interval, open_time)
);

create table if not exists trades_stream (
  id text primary key,
  symbol text not null,
  price numeric not null,
  qty numeric not null,
  trade_time bigint not null,
  is_buyer_maker boolean not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists orderbook_snapshots (
  id bigserial primary key,
  symbol text not null,
  event_time bigint not null,
  best_bid numeric not null,
  best_ask numeric not null,
  bid_depth numeric not null,
  ask_depth numeric not null,
  spread numeric not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists sentiment_signals (
  id uuid primary key default uuid_generate_v4(),
  symbol text not null,
  provider text not null,
  score numeric not null check (score >= -1 and score <= 1),
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists onchain_signals (
  id uuid primary key default uuid_generate_v4(),
  symbol text not null,
  provider text not null,
  score numeric not null check (score >= -1 and score <= 1),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists strategy_configs (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  strategy_name text not null,
  is_enabled boolean not null default true,
  params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(bot_id, strategy_name)
);

create table if not exists strategy_allocations (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  regime text not null,
  strategy_name text not null,
  weight numeric not null check (weight >= 0 and weight <= 1),
  score numeric not null default 0,
  drawdown numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists positions (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  symbol text not null,
  side trade_side not null,
  status position_status not null default 'open',
  entry_price numeric not null,
  current_price numeric not null,
  quantity numeric not null,
  stop_loss numeric,
  take_profit numeric,
  trailing_stop numeric,
  realized_pnl numeric not null default 0,
  unrealized_pnl numeric not null default 0,
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists orders (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  position_id uuid references positions(id),
  symbol text not null,
  side trade_side not null,
  status order_status not null default 'new',
  type text not null,
  quantity numeric not null,
  price numeric,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists fills (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references orders(id) on delete cascade,
  fill_price numeric not null,
  fill_qty numeric not null,
  fee numeric not null,
  fee_asset text not null default 'USDT',
  filled_at timestamptz not null default now()
);

create table if not exists risk_events (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  event_type text not null,
  severity text not null check (severity in ('info','warning','critical')),
  message text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists bot_events (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists backtest_runs (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid references bots(id),
  symbol text not null,
  interval text not null,
  status text not null check (status in ('running','completed','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  config jsonb not null default '{}'::jsonb
);

create table if not exists backtest_results (
  id uuid primary key default uuid_generate_v4(),
  run_id uuid not null references backtest_runs(id) on delete cascade,
  total_return numeric not null,
  max_drawdown numeric not null,
  win_rate numeric not null,
  sharpe numeric not null,
  equity_curve jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists backtest_trades (
  id uuid primary key default uuid_generate_v4(),
  run_id uuid not null references backtest_runs(id) on delete cascade,
  symbol text not null,
  side trade_side not null,
  entry_price numeric not null,
  exit_price numeric,
  qty numeric not null,
  pnl numeric,
  opened_at bigint not null,
  closed_at bigint,
  created_at timestamptz not null default now()
);

create table if not exists daily_performance (
  id uuid primary key default uuid_generate_v4(),
  bot_id uuid not null references bots(id) on delete cascade,
  date date not null,
  equity numeric not null,
  daily_pnl numeric not null,
  drawdown numeric not null,
  created_at timestamptz not null default now(),
  unique(bot_id, date)
);

create table if not exists system_logs (
  id bigserial primary key,
  level text not null,
  module text not null,
  message text not null,
  correlation_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

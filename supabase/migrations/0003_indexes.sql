create index if not exists idx_klines_symbol_interval_time on klines(symbol, interval, open_time desc);
create index if not exists idx_trades_stream_symbol_time on trades_stream(symbol, trade_time desc);
create index if not exists idx_orderbook_symbol_event_time on orderbook_snapshots(symbol, event_time desc);
create index if not exists idx_positions_bot_symbol_status on positions(bot_id, symbol, status);
create index if not exists idx_orders_bot_created on orders(bot_id, created_at desc);
create index if not exists idx_risk_events_bot_created on risk_events(bot_id, created_at desc);
create index if not exists idx_backtest_runs_status_started on backtest_runs(status, started_at desc);
create index if not exists idx_daily_performance_bot_date on daily_performance(bot_id, date desc);
create index if not exists idx_system_logs_created on system_logs(created_at desc);

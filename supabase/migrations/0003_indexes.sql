create index if not exists idx_klines_symbol_close_time on klines(symbol, close_time desc);
create index if not exists idx_trades_stream_symbol_trade_time on trades_stream(symbol, trade_time desc);
create index if not exists idx_orderbook_symbol_ts on orderbook_snapshots(symbol, ts desc);
create index if not exists idx_positions_bot_symbol on positions(bot_id, symbol);
create index if not exists idx_orders_bot_created on orders(bot_id, created_at desc);
create index if not exists idx_risk_events_created on risk_events(created_at desc);
create index if not exists idx_backtest_runs_symbol on backtest_runs(symbol, started_at desc);

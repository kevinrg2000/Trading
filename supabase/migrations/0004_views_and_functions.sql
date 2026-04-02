create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create or replace view v_open_positions as
select bot_id, symbol, side, qty, entry_price, unrealized_pnl, created_at
from positions where status = 'open';

create or replace view v_latest_signal as
select symbol, max(created_at) as last_signal_at, avg(score) as avg_signal
from sentiment_signals
group by symbol;

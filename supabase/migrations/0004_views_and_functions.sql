create or replace function public.touch_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger trg_bots_updated before update on bots
for each row execute procedure public.touch_updated_at();
create trigger trg_exchange_updated before update on exchange_connections
for each row execute procedure public.touch_updated_at();
create trigger trg_strategy_configs_updated before update on strategy_configs
for each row execute procedure public.touch_updated_at();
create trigger trg_orders_updated before update on orders
for each row execute procedure public.touch_updated_at();

create or replace view v_open_positions as
select p.*, b.name as bot_name
from positions p
join bots b on b.id = p.bot_id
where p.status = 'open';

create or replace view v_bot_latest_performance as
select dp.*
from daily_performance dp
join (
  select bot_id, max(date) as max_date
  from daily_performance
  group by bot_id
) m on m.bot_id = dp.bot_id and m.max_date = dp.date;

create or replace function public.compute_daily_drawdown(p_bot_id uuid)
returns numeric as $$
declare
  peak_equity numeric;
  current_equity numeric;
begin
  select max(equity), max(equity) filter (where date = current_date)
  into peak_equity, current_equity
  from daily_performance
  where bot_id = p_bot_id;

  if peak_equity is null or current_equity is null or peak_equity = 0 then
    return 0;
  end if;

  return ((peak_equity - current_equity) / peak_equity) * 100;
end;
$$ language plpgsql stable;

insert into profiles (id, email, display_name)
values ('00000000-0000-0000-0000-000000000001', 'bot@example.com', 'Bot Operator')
on conflict (id) do nothing;

insert into bots (id, owner_id, name, status, mode, config)
values (
  '10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000001',
  'BotWOW-MVP',
  'idle',
  'paper',
  '{"symbol":"BTCUSDT","interval":"1m"}'::jsonb
)
on conflict (id) do nothing;

insert into watched_symbols (bot_id, symbol, interval)
values ('10000000-0000-0000-0000-000000000001', 'BTCUSDT', '1m')
on conflict do nothing;

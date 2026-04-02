insert into profiles(user_id, display_name) values ('00000000-0000-0000-0000-000000000001','local-user') on conflict do nothing;
insert into bots(profile_id, name, mode, status)
select id, 'paper-bot', 'paper', 'idle' from profiles limit 1;

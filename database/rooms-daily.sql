-- Supabase only: deletes rooms older than 3 days, every night
create extension if not exists pg_cron;
select cron.schedule('clear-rooms', '17 19 * * *', 'select rooms.clear()');

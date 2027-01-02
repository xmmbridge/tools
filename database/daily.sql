-- How everyone did at Daily Suit (tools.xmmbridge.club/daily). In the same Supabase project as rooms.sql, but separate from it.
-- Kept for each finished day: four scores and a scrambled id. No names, and the id is different every day, so nobody can be followed from day to day.
-- The public key can only call daily_done. Test changes with database/test_daily.py on a local copy first.
begin;
create schema daily;
revoke all on schema daily from public;

create table daily.result (
  day int not null, who text not null, s int[] not null, made timestamptz not null default now(), primary key (day, who)
);
alter table daily.result enable row level security;

-- Day 1 is 2 January 2027, and days change at midnight in Singapore, as in public/daily/daily.js
create function daily.today() returns int language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Singapore')::date - date '2027-01-01' $$;

-- Answers how everyone did on a day. With p_count, adds these scores first, once for each browser.
-- p_count is for suits played on their own day. They may arrive up to 3 days late, from a phone that was offline.
-- below and above leave the caller out. best: how many found the best line on each suit.
create function public.daily_done(p_day int, p_who text, p_scores int[], p_count boolean) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare id text; mine int; today int := daily.today();
begin
  if p_day is null or p_day < 1 or p_day > today then return '{"error": "DAY"}'; end if;
  if p_who is null or p_who !~ '^[0-9a-f-]{36}$' or array_ndims(p_scores) is distinct from 1 or array_length(p_scores, 1) <> 4
    or exists (select from unnest(p_scores) x where x is null or not (x between 0 and 80 or x = 100)) then return '{"error": "SCORE"}'; end if;
  id := encode(sha256(convert_to(p_who || '/' || p_day, 'UTF8')), 'hex');
  if p_count and p_day >= today - 3 and (select count(*) from daily.result r where r.day = p_day) < 20000 then
    insert into daily.result (day, who, s) values (p_day, id, p_scores) on conflict do nothing;
  end if;
  -- The first scores are the ones that count, whatever is sent later
  select coalesce((select r.s from daily.result r where r.day = p_day and r.who = id), p_scores) into p_scores;
  mine := p_scores[1] + p_scores[2] + p_scores[3] + p_scores[4];
  return (select jsonb_build_object('n', count(*), 'average', round(avg(x.t))::int,
      'below', count(*) filter (where x.t < mine), 'above', count(*) filter (where x.t > mine), 'counted', coalesce(bool_or(x.who = id), false),
      'best', jsonb_build_array(count(*) filter (where x.s[1] = 100), count(*) filter (where x.s[2] = 100), count(*) filter (where x.s[3] = 100), count(*) filter (where x.s[4] = 100)))
    from (select r.who, r.s, r.s[1] + r.s[2] + r.s[3] + r.s[4] as t from daily.result r where r.day = p_day) x);
end $$;

revoke all on all functions in schema daily from public;
revoke all on function public.daily_done from public;
grant execute on function public.daily_done to anon;
notify pgrst, 'reload schema';
commit;

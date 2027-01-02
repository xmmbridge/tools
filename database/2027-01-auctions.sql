-- Adds auctions to a database already set up from rooms.sql. rooms.sql has all of this in it, so a new database doesn't need this file.
-- Safe while rooms are open: pages from before this change keep working, and nothing already saved is touched.
begin;
alter table rooms.room add column bids boolean not null default false;
alter table rooms.score add column calls text not null default '';
-- The auction to keep with a score: tidied, or '' unless it is legal, complete and ends in that very contract.
-- It is never a reason to refuse a score. Dealer N deals board 1, E board 2, and so on, as on the boards themselves.
create function rooms.auction(t text, board int, s jsonb) returns text language plpgsql immutable set search_path = '' as $$
declare a text[]; c text; i int := 0; hi int := 0; rank int; who int := -1; dbl text := ''; p int := 0; strain text; k int; ends int := 4;
begin
  if coalesce(t, '') = '' or length(t) > 1000 or s ? 'np' then return ''; end if; a := string_to_array(trim(t), ' ');
  foreach c in array a loop
    if p >= ends then return ''; end if; -- it was already over
    if c = 'P' then p := p + 1;
    elsif c = 'X' then if who < 0 or dbl <> '' or (i - who) % 2 = 0 then return ''; end if; dbl := 'x'; p := 0;
    elsif c = 'XX' then if dbl <> 'x' or (i - who) % 2 = 1 then return ''; end if; dbl := 'xx'; p := 0;
    elsif c ~ '^[1-7][CDHSN]$' then rank := left(c, 1)::int * 5 + strpos('CDHSN', right(c, 1)); if rank <= hi then return ''; end if; hi := rank; who := i; dbl := ''; p := 0; ends := 3;
    else return ''; end if; i := i + 1;
  end loop;
  if p < ends then return ''; end if; if who < 0 then return case when s ? 'pass' then array_to_string(a, ' ') else '' end; end if; if s ? 'pass' then return ''; end if;
  strain := right(a[who + 1], 1); for k in 0..who loop if k % 2 = who % 2 and a[k + 1] ~ '^[1-7]' and right(a[k + 1], 1) = strain then i := k; exit; end if; end loop; -- i: who bid the suit first
  return case when s->>'level' = left(a[who + 1], 1) and s->>'strain' = case strain when 'N' then 'NT' else strain end and s->>'dbl' = dbl and s->>'by' = substr('NESW', (board - 1 + i) % 4 + 1, 1) then array_to_string(a, ' ') else '' end;
end $$;

create or replace function rooms.show(r uuid, me int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('v', x.version, 'code', x.code, 'title', x.title, 'mode', x.mode, 'held', x.held, 'plan', x.plan, 'round', x.round, 'last', x.last, 'me', me, 'ends', x.made + interval '3 days',
    'key', rooms.hash(x.id::text),
    'pairs', (select jsonb_agg(jsonb_build_object('pair', p.pair, 'a', p.a, 'b', p.b, 'on', p.pin is not null) || case when me = 0 or me = p.pair then jsonb_build_object('pin', p.pin) else '{}' end order by p.pair) from rooms.pair p where p.room = r),
    'scores', (select coalesce(jsonb_agg(jsonb_build_object('round', s.round, 'table', s.tbl, 'board', s.board, 'ns', s.ns, 'ew', s.ew, 'result', s.result, 'by', s.by_pair, 'agreed', s.agreed, 'queried', s.queried, 'calls', s.calls) order by s.round, s.tbl, s.board), '[]')
      from rooms.score s where s.room = r and (me = 0 or me in (s.ns, s.ew) or x.round > x.last)),
    'tables', (select coalesce(jsonb_agg(jsonb_build_object('table', g.tbl, 'done', g.done, 'of', g.n) order by g.tbl), '[]') from (
      select g.tbl, count(*) n, count(*) filter (where s.agreed) done from rooms.games(x.plan) g left join rooms.score s on s.room = r and s.round = g.round and s.tbl = g.tbl and s.board = g.board where g.round = x.round group by g.tbl) g),
    'hands', (select coalesce(jsonb_object_agg(h.board, h.hand), '{}') from rooms.hand h where h.room = r and (x.round > x.last or h.board in (
      select g.board from rooms.games(x.plan) g where g.round < x.round and me in (g.ns, g.ew)))),
    'bids', x.bids, 'dealt', (select count(*) from rooms.hand h where h.room = r), 'members', exists (select from rooms.member m where m.room = r))
    || case when me = 0 then jsonb_build_object('hostpin', x.pin) else '{}' end
  from rooms.room x where x.id = r
$$;
drop function public.room_score(text, int, int, jsonb); -- it gains p_calls, and two versions side by side would confuse the API
create function public.room_score(p_token text, p_round int, p_board int, p_result jsonb, p_calls text default '') returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare w record; x rooms.room; g record;
begin
  select * into w from rooms.who(p_token); if w.room is null then return '{"error": "GONE"}'; end if;
  select * into x from rooms.room where id = w.room for update;
  if not rooms.valid(p_result) then return '{"error": "SCORE"}'; end if; if p_round is distinct from x.round or w.pair = 0 then return '{"error": "LATE"}'; end if;
  select * into g from rooms.games(x.plan) y where y.round = x.round and y.board = p_board and w.pair in (y.ns, y.ew); if g.board is null then return '{"error": "BOARD"}'; end if;
  insert into rooms.score as o (room, round, tbl, board, ns, ew, result, by_pair, calls) values (x.id, x.round, g.tbl, g.board, g.ns, g.ew, p_result, w.pair, case when x.bids then rooms.auction(p_calls, g.board, p_result) else '' end)
    on conflict (room, round, tbl, board) do update set result = excluded.result, calls = excluded.calls, queried = false, agreed = o.agreed and o.result = excluded.result,
      by_pair = case when o.agreed and o.result = excluded.result then o.by_pair else excluded.by_pair end;
  perform rooms.bump(x.id); return '{"ok": true}';
end $$;
create or replace function public.room_host(p_token text, p_do text, p_data jsonb default '{}') returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare w record; x rooms.room; g record;
begin
  select * into w from rooms.who(p_token); if w.room is null then return '{"error": "GONE"}'; end if; if w.pair <> 0 then return '{"error": "HOST"}'; end if;
  select * into x from rooms.room where id = w.room for update;
  if p_do = 'start' then if x.round = 0 then update rooms.room set round = 1 where id = x.id; end if;
  elsif p_do = 'next' then if (p_data->>'round')::int is distinct from x.round or x.round not between 1 and x.last then return '{"error": "LATE"}'; end if; update rooms.room set round = round + 1 where id = x.id;
  elsif p_do = 'free' then delete from rooms.phone where room = x.id and pair = (p_data->>'pair')::int; update rooms.pair set pin = null, misses = 0 where room = x.id and pair = (p_data->>'pair')::int;
  elsif p_do = 'hands' then
    if pg_column_size(p_data) > 200000 then return '{"error": "BIG"}'; end if; delete from rooms.hand where room = x.id;
    insert into rooms.hand (room, board, hand) select x.id, k::int, v from jsonb_each(p_data) y(k, v) where k ~ '^[0-9]{1,3}$' and k::int in (select z.board from rooms.games(x.plan) z);
  elsif p_do = 'members' then
    if jsonb_typeof(p_data) is distinct from 'object' or pg_column_size(p_data) > 800000 then return '{"error": "BIG"}'; end if;
    insert into rooms.member (room, list) values (x.id, p_data) on conflict (room) do update set list = excluded.list;
  elsif p_do = 'score' then
    select * into g from rooms.games(x.plan) y where y.round = (p_data->>'round')::int and y.tbl = (p_data->>'table')::int and y.board = (p_data->>'board')::int; if g.board is null or g.round > x.round then return '{"error": "BOARD"}'; end if;
    if p_data->'result' is null or jsonb_typeof(p_data->'result') = 'null' then delete from rooms.score where room = x.id and round = g.round and tbl = g.tbl and board = g.board;
    elsif not rooms.valid(p_data->'result') then return '{"error": "SCORE"}';
    else insert into rooms.score (room, round, tbl, board, ns, ew, result, by_pair, agreed, calls) values (x.id, g.round, g.tbl, g.board, g.ns, g.ew, p_data->'result', 0, true, rooms.auction(p_data->>'calls', g.board, p_data->'result'))
      on conflict (room, round, tbl, board) do update set result = excluded.result, by_pair = 0, agreed = true, queried = false, calls = excluded.calls; end if;
    perform rooms.settle(x.id); return '{"ok": true}';
  elsif p_do = 'bids' then update rooms.room set bids = coalesce((p_data->>'on')::boolean, false) where id = x.id;
  elsif p_do = 'close' then delete from rooms.room where id = x.id; return '{"ok": true}';
  else return '{"error": "WHAT"}'; end if;
  perform rooms.bump(x.id); return '{"ok": true}';
exception when invalid_text_representation or numeric_value_out_of_range then return '{"error": "SCORE"}';
end $$;
revoke all on function rooms.auction, public.room_score from public;
grant execute on function public.room_score to anon;
notify pgrst, 'reload schema';
commit;

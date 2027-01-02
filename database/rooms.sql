-- Online rooms for tools.xmmbridge.club/room. Phones belong to pairs, not tables.
-- The tables sit in a schema the API doesn't show, so the public key can only call the room_ functions at the end.
-- Set up in the Supabase project xmmbridge-tools. Test changes with database/test_rooms.py on a local copy first.
-- Every function answers {"error": "WORD"} instead of failing, so the page can say what went wrong.
-- Rounds: 0 is waiting to start, 1 to n is playing that round, n + 1 is finished. Going up a round locks the last one's scores and
-- lets each pair see the hands of the boards it has just played. That is checked here, never on the phone.

create schema rooms;
revoke all on schema rooms from public;

create table rooms.room (
  id uuid primary key default gen_random_uuid(), code text not null unique, host text not null, -- host: hash of the host's token
  title text not null, mode text not null check (mode in ('mp', 'imps', 'teams')), plan jsonb not null, held date not null,
  round int not null default 0, last int not null, version bigint not null default 1, made timestamptz not null default now(),
  pin text not null default '', misses int not null default 0, missed timestamptz not null default now(), -- the host's PIN, for hosting from another device
  bids boolean not null default false -- players are asked for the auction too
);
create index on rooms.room (made);
create table rooms.pair (
  room uuid not null references rooms.room on delete cascade, pair int not null, a text not null default '', b text not null default '',
  pin text, misses int not null default 0, primary key (room, pair)
);
create table rooms.phone (token text primary key, room uuid not null references rooms.room on delete cascade, pair int not null); -- pair 0: another device of the host's
create index on rooms.phone (room);
create table rooms.score (
  room uuid not null references rooms.room on delete cascade, round int not null, tbl int not null, board int not null, ns int not null, ew int not null,
  result jsonb not null, by_pair int not null, agreed boolean not null default false, queried boolean not null default false,
  calls text not null default '', -- the auction, from the dealer: '1D P 1S X P P P'. Empty when nobody entered it.
  primary key (room, round, tbl, board)
);
create table rooms.hand (room uuid not null references rooms.room on delete cascade, board int not null, hand jsonb not null, primary key (room, board));
-- The host's member list, {"number": "name"}, so players can join with a member number. Nothing else about members is kept, and it goes when the room does.
create table rooms.member (room uuid primary key references rooms.room on delete cascade, list jsonb not null, looks int not null default 0);
alter table rooms.member enable row level security;
alter table rooms.room enable row level security; alter table rooms.pair enable row level security; alter table rooms.phone enable row level security; alter table rooms.score enable row level security; alter table rooms.hand enable row level security;

create function rooms.hash(t text) returns text language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex') $$;
create function rooms.token() returns text language sql volatile set search_path = '' as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;
create function rooms.tidy(t text) returns text language sql immutable set search_path = '' as $$ select left(trim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')), 40) $$;
create function rooms.bump(r uuid) returns void language sql volatile set search_path = '' as $$ update rooms.room set version = version + 1 where id = r $$;
create function rooms.clear() returns void language sql volatile set search_path = '' as $$ delete from rooms.room where made < now() - interval '3 days' $$;

-- Who is calling. pair 0 is the host. Nothing comes back for a token that isn't known.
create function rooms.who(t text) returns table (room uuid, pair int) language sql stable set search_path = '' as $$
  select r.id, 0 from rooms.room r where r.host = rooms.hash(t) and r.made > now() - interval '3 days'
  union all select p.room, p.pair from rooms.phone p join rooms.room r on r.id = p.room where p.token = rooms.hash(t) and r.made > now() - interval '3 days'
$$;

-- One row for every board at every table in the plan
create function rooms.games(plan jsonb) returns table (round int, tbl int, ns int, ew int, board int) language sql immutable set search_path = '' as $$
  select (r->>'round')::int, (g->>'table')::int, (g->>'ns')::int, (g->>'ew')::int, b::int
  from jsonb_array_elements(plan->'rounds') r, jsonb_array_elements(r->'games') g, jsonb_array_elements_text(g->'boards') b
$$;

-- A score is {"np": true} (not played), {"pass": true}, or a contract. Anything else, or anything extra, is refused.
create function rooms.valid(s jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(s = '{"np": true}' or s = '{"pass": true}' or (
    jsonb_typeof(s) = 'object' and (select count(*) from jsonb_object_keys(s)) = 6
    and s->>'level' ~ '^[1-7]$' and s->>'strain' in ('C', 'D', 'H', 'S', 'NT') and s->>'dbl' in ('', 'x', 'xx') and s->>'by' in ('N', 'E', 'S', 'W')
    and s->>'tricks' ~ '^([0-9]|1[0-3])$' and s->>'lead' ~ '^([SHDC][AKQJT2-9])?$'), false)
$$;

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

-- Moves on as soon as every score of the round is in and agreed
create function rooms.settle(r uuid) returns void language plpgsql volatile set search_path = '' as $$
declare x rooms.room;
begin
  select * into x from rooms.room where id = r;
  if x.round between 1 and x.last and not exists (
    select from rooms.games(x.plan) g left join rooms.score s on s.room = r and s.round = g.round and s.tbl = g.tbl and s.board = g.board
    where g.round = x.round and not coalesce(s.agreed, false)) then
    update rooms.room set round = round + 1 where id = r;
  end if;
  perform rooms.bump(r);
end $$;

-- ---- what pages can call ----

create function public.room_create(p_title text, p_mode text, p_held date, p_plan jsonb, p_names jsonb default '[]', p_hands jsonb default '{}') returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare t text := rooms.token(); pin text := lpad((('x' || substr(rooms.token(), 1, 7))::bit(28)::int % 1000000)::text, 6, '0'); c text; r uuid; n int; l int; letters text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; h bytea;
begin
  perform rooms.clear();
  if pg_column_size(p_plan) > 60000 or pg_column_size(p_hands) > 200000 or pg_column_size(p_names) > 10000 then return '{"error": "BIG"}'; end if;
  if (select count(*) from rooms.room where made > now() - interval '1 hour') >= 60 then return '{"error": "BUSY"}'; end if;
  if p_mode not in ('mp', 'imps', 'teams') or p_held is null then return '{"error": "PLAN"}'; end if;
  begin -- the plan has to make sense: whole numbers, rounds in order, no pair or table twice in a round, no pair playing a board twice
    n := (p_plan->>'pairs')::int; l := jsonb_array_length(p_plan->'rounds');
    if n not between 4 and 40 or l not between 1 and 20 or (select count(*) from rooms.games(p_plan)) not between 1 and 1500
      or exists (select from jsonb_array_elements(p_plan->'rounds') with ordinality x(v, i) where (v->>'round')::int is distinct from i::int)
      or exists (select from rooms.games(p_plan) g where g.round is null or g.tbl is null or g.ns is null or g.ew is null or g.ns = g.ew or g.ns not between 1 and n or g.ew not between 1 and n or g.tbl not between 1 and 20 or g.board not between 1 and 999)
      or (select count(distinct g.round) from rooms.games(p_plan) g) <> l
      or exists (select from rooms.games(p_plan) g group by g.round, g.tbl having count(distinct (g.ns, g.ew)) > 1)
      or exists (select from (select g.round, g.tbl, g.board, g.ns as p from rooms.games(p_plan) g union all select g.round, g.tbl, g.board, g.ew from rooms.games(p_plan) g) s group by s.p, s.board having count(*) > 1)
      or exists (select from (select g.round, g.tbl, g.ns as p from rooms.games(p_plan) g union all select g.round, g.tbl, g.ew from rooms.games(p_plan) g) s group by s.p, s.round having count(distinct s.tbl) > 1)
    then return '{"error": "PLAN"}'; end if;
  exception when others then return '{"error": "PLAN"}'; end;
  loop
    h := decode(rooms.token(), 'hex'); select string_agg(substr(letters, get_byte(h, i) % 31 + 1, 1), '') into c from generate_series(0, 5) i;
    exit when not exists (select from rooms.room where code = c);
  end loop;
  insert into rooms.room (code, host, pin, title, mode, plan, held, last) values (c, rooms.hash(t), pin, coalesce(nullif(rooms.tidy(p_title), ''), 'Bridge session'), p_mode, p_plan, p_held, l) returning id into r;
  insert into rooms.pair (room, pair, a, b) select r, i, rooms.tidy(p_names->(i - 1)->>0), rooms.tidy(p_names->(i - 1)->>1) from generate_series(1, n) i;
  insert into rooms.hand (room, board, hand) select r, k::int, v from jsonb_each(case when jsonb_typeof(p_hands) = 'object' then p_hands else '{}' end) x(k, v) where k ~ '^[0-9]{1,3}$' and k::int in (select g.board from rooms.games(p_plan) g);
  return jsonb_build_object('code', c, 'token', t, 'pin', pin);
end $$;

-- What someone with only the code may see: enough to pick a pair. Once it is over, they may see everything.
create function public.room_look(p_code text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare x rooms.room;
begin
  select * into x from rooms.room where code = upper(trim(p_code)) and made > now() - interval '3 days'; if x.id is null then return '{"error": "CODE"}'; end if;
  return jsonb_build_object('code', x.code, 'title', x.title, 'type', x.plan->>'type', 'done', x.round > x.last, 'members', exists (select from rooms.member m where m.room = x.id),
    'pairs', (select jsonb_agg(jsonb_build_object('pair', p.pair, 'a', p.a, 'b', p.b, 'on', p.pin is not null) order by p.pair) from rooms.pair p where p.room = x.id))
    || case when x.round > x.last then jsonb_build_object('state', rooms.show(x.id, null)) else '{}' end;
end $$;

-- The name for one member number. Limited, so a room code can't be used to read out the whole list.
create function public.room_member(p_code text, p_number int) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare m rooms.member; n text;
begin
  select y.* into m from rooms.member y join rooms.room x on x.id = y.room where x.code = upper(trim(p_code)) and x.made > now() - interval '3 days' and x.round <= x.last for update of y;
  if m.room is null then return '{"error": "CODE"}'; end if; if m.looks >= 300 then return '{"error": "LOOKS"}'; end if;
  update rooms.member set looks = looks + 1 where room = m.room; n := rooms.tidy(m.list->>p_number::text);
  return case when n = '' then '{"error": "MEMBER"}'::jsonb else jsonb_build_object('name', n) end;
end $$;

-- The first phone for a pair gets a PIN. Another phone needs that PIN, so nobody can join as a pair that has already seen the hands.
create function public.room_join(p_code text, p_pair int, p_a text default '', p_b text default '', p_pin text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare x rooms.room; p rooms.pair; t text := rooms.token();
begin
  select * into x from rooms.room where code = upper(trim(p_code)) and made > now() - interval '3 days' for update; if x.id is null then return '{"error": "CODE"}'; end if;
  select * into p from rooms.pair where room = x.id and pair = p_pair; if p.room is null then return '{"error": "PAIR"}'; end if;
  if p.pin is not null then
    if p.misses >= 10 then return '{"error": "BLOCKED"}'; end if;
    if p_pin is null then return '{"error": "TAKEN"}'; end if;
    if p.pin <> trim(p_pin) then update rooms.pair set misses = misses + 1 where room = x.id and pair = p_pair; return '{"error": "PIN"}'; end if;
    if (select count(*) from rooms.phone f where f.room = x.id and f.pair = p_pair) >= 6 then return '{"error": "PHONES"}'; end if;
    update rooms.pair set misses = 0 where room = x.id and pair = p_pair;
  else
    update rooms.pair set pin = lpad((('x' || substr(rooms.token(), 1, 7))::bit(28)::int % 10000)::text, 4, '0'), misses = 0,
      a = coalesce(nullif(rooms.tidy(p_a), ''), a), b = coalesce(nullif(rooms.tidy(p_b), ''), b) where room = x.id and pair = p_pair;
  end if;
  insert into rooms.phone (token, room, pair) values (rooms.hash(t), x.id, p_pair); perform rooms.bump(x.id);
  return jsonb_build_object('token', t, 'pair', p_pair, 'code', x.code);
end $$;

-- The host, on another device. Players know the code too, so 10 wrong PINs stop all tries for 15 minutes. The first device keeps working.
create function public.room_back(p_code text, p_pin text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare x rooms.room; t text := rooms.token();
begin
  select * into x from rooms.room where code = upper(trim(p_code)) and made > now() - interval '3 days' for update; if x.id is null then return '{"error": "CODE"}'; end if;
  if x.misses >= 10 and x.missed > now() - interval '15 minutes' then return '{"error": "WAIT"}'; end if;
  if x.pin = '' or x.pin is distinct from trim(p_pin) then update rooms.room set misses = case when x.misses >= 10 then 1 else x.misses + 1 end, missed = now() where id = x.id; return '{"error": "PIN"}'; end if;
  if (select count(*) from rooms.phone f where f.room = x.id and f.pair = 0) >= 10 then return '{"error": "PHONES"}'; end if;
  update rooms.room set misses = 0 where id = x.id; insert into rooms.phone (token, room, pair) values (rooms.hash(t), x.id, 0);
  return jsonb_build_object('token', t, 'title', x.title);
end $$;

-- Everything one caller may know. me: a pair, 0 for the host, null for anyone with the code of a finished room.
create function rooms.show(r uuid, me int) returns jsonb language sql stable set search_path = '' as $$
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

create function public.room_state(p_token text, p_version bigint default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare w record; v bigint;
begin
  select * into w from rooms.who(p_token); if w.room is null then return '{"error": "GONE"}'; end if;
  select version into v from rooms.room where id = w.room; if v = p_version then return jsonb_build_object('v', v); end if;
  return rooms.show(w.room, w.pair);
end $$;

-- Either pair at the table may enter a score, and entering it again cancels the agreement. Changing only the auction doesn't: pairs agree to scores.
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

-- The other pair agrees or not. p_result is what they were looking at, so nobody agrees to a score that has just changed.
-- p_here: they agreed on the phone that entered it, which only counts while they have no phone of their own.
create function public.room_agree(p_token text, p_round int, p_board int, p_result jsonb, p_yes boolean, p_here boolean default false) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare w record; x rooms.room; s rooms.score; other int;
begin
  select * into w from rooms.who(p_token); if w.room is null then return '{"error": "GONE"}'; end if;
  select * into x from rooms.room where id = w.room for update; if p_round is distinct from x.round then return '{"error": "LATE"}'; end if;
  select * into s from rooms.score y where y.room = x.id and y.round = x.round and y.board = p_board and w.pair in (y.ns, y.ew); if s.room is null then return '{"error": "BOARD"}'; end if;
  if s.result <> p_result then return '{"error": "CHANGED"}'; end if;
  other := case when s.by_pair = s.ns then s.ew else s.ns end;
  if w.pair <> other and not (p_here and not exists (select from rooms.phone f where f.room = x.id and f.pair = other)) then return '{"error": "OTHER"}'; end if;
  update rooms.score set agreed = p_yes, queried = not p_yes where room = x.id and round = s.round and tbl = s.tbl and board = s.board;
  perform rooms.settle(x.id); return '{"ok": true}';
end $$;

create function public.room_names(p_token text, p_pair int, p_a text, p_b text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare w record;
begin
  select * into w from rooms.who(p_token); if w.room is null then return '{"error": "GONE"}'; end if; if w.pair not in (0, p_pair) then return '{"error": "OTHER"}'; end if;
  update rooms.pair set a = rooms.tidy(p_a), b = rooms.tidy(p_b) where room = w.room and pair = p_pair; perform rooms.bump(w.room); return '{"ok": true}';
end $$;

-- Host only. start; next: end the round now, even with scores missing; free: take a pair off its phones; score: set or clear any score; hands: add or replace; members: add or replace the list; bids: ask for the auction or stop; close: delete the room.
create function public.room_host(p_token text, p_do text, p_data jsonb default '{}') returns jsonb language plpgsql volatile security definer set search_path = '' as $$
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

revoke all on all functions in schema rooms from public;
revoke all on function public.room_create, public.room_look, public.room_back, public.room_member, public.room_join, public.room_state, public.room_score, public.room_agree, public.room_names, public.room_host from public;
grant execute on function public.room_create, public.room_look, public.room_back, public.room_member, public.room_join, public.room_state, public.room_score, public.room_agree, public.room_names, public.room_host to anon;

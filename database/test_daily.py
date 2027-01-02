"""Tests database/daily.sql as the public key sees it. Needs a local Postgres with an `anon` role and the file loaded, with nobody's scores in it:
   ROOMS_DB="host=localhost dbname=daily user=anon password=x" python3 database/test_daily.py"""
import datetime, os, psycopg2, uuid
db = psycopg2.connect(os.environ['ROOMS_DB']); db.autocommit = True
def done(day, who, s, count=True):
    with db.cursor() as c: c.execute('select public.daily_done(%s, %s, %s::int[], %s)', (day, who, s, count)); return c.fetchone()[0]
T = ((datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=8)).date() - datetime.date(2027, 1, 1)).days; a, b, c, d = (str(uuid.uuid4()) for _ in range(4))
assert T >= 1, 'day 1 is 2 January 2027'
assert done(T, a, [100, 80, 0, 100]) == dict(n=1, average=280, below=0, above=0, counted=True, best=[1, 0, 0, 1])
assert done(T, a, [100, 100, 100, 100]) == dict(n=1, average=280, below=0, above=0, counted=True, best=[1, 0, 0, 1]), 'only the first scores count'
assert done(T, b, [100, 100, 100, 100]) == dict(n=2, average=340, below=1, above=0, counted=True, best=[2, 1, 1, 2])
assert done(T, c, [0, 0, 0, 0]) == dict(n=3, average=227, below=0, above=2, counted=True, best=[2, 1, 1, 2])
assert done(T, d, [70, 70, 70, 100], False) == dict(n=3, average=227, below=2, above=1, counted=False, best=[2, 1, 1, 2]), 'looking adds nobody'
for day in (0, -1, T + 1, None): assert done(day, a, [1, 1, 1, 1]) == {'error': 'DAY'}
for s in ([1, 1, 1], [1, 1, 1, 1, 1], [90, 1, 1, 1], [-1, 1, 1, 1], [101, 1, 1, 1], [None, 1, 1, 1], [], None, [[1, 1], [1, 1]]): assert done(T, d, s) == {'error': 'SCORE'}, s
for w in ('x', '', None, 'z' * 36, '0' * 5000): assert done(T, w, [1, 1, 1, 1]) == {'error': 'SCORE'}
for q in ['select * from daily.result', 'select daily.today()', 'insert into daily.result values (1, 1, null)']:
    try:
        with db.cursor() as k: k.execute(q); raise SystemExit('REACHABLE: ' + q)
    except psycopg2.errors.InsufficientPrivilege: pass
print('All good')

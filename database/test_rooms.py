"""Tests database/rooms.sql as the public key sees it. Needs a local Postgres with an `anon` role and the file loaded:
   ROOMS_DB="host=localhost dbname=rooms user=anon password=x" python3 database/test_rooms.py"""
import json, os, subprocess, psycopg2
db = psycopg2.connect(os.environ['ROOMS_DB']); db.autocommit = True
def call(fn, **a):
    with db.cursor() as c: c.execute(f"select public.room_{fn}({', '.join(f'{k} => %s' + ('::jsonb' if isinstance(v, (dict, list)) else '') for k, v in a.items())})", [json.dumps(v) if isinstance(v, (dict, list)) else v for v in a.values()]); return c.fetchone()[0]
plan = lambda **o: json.loads(subprocess.check_output(['node', '-e', f"console.log(JSON.stringify(require('./public/shared/movement.js').plan({json.dumps(o)})))"]))
def err(r, word): assert r.get('error') == word, (r, word)
NT = lambda by='N', t=9: dict(level=3, strain='NT', dbl='', by=by, tricks=t, lead='HQ')
P = plan(entries=6, boards=4); hands = {str(b): {'secret': b} for b in range(1, 21)}
made = call('create', p_title='  Test   game ', p_mode='mp', p_held='2027-01-02', p_plan=P, p_names=[['Ann', 'Bob']], p_hands=hands); code, host = made['code'], made['token']
assert len(code) == 6; look = call('look', p_code=code.lower()); assert look['title'] == 'Test game' and look['pairs'][0]['a'] == 'Ann' and 'state' not in look and 'secret' not in json.dumps(look) and 'pin' not in json.dumps(look)
# joining
err(call('look', p_code='NOPE22'), 'CODE'); err(call('join', p_code=code, p_pair=9), 'PAIR'); t = {}
for p in range(1, 7):
    if p != 5: t[p] = call('join', p_code=code, p_pair=p, p_a=f'A{p}', p_b=f'B{p}')['token']
pin = call('state', p_token=t[1])['pairs'][0]['pin']; assert len(pin) == 4; wrong = '0000' if pin != '0000' else '1111'
err(call('join', p_code=code, p_pair=1), 'TAKEN'); err(call('join', p_code=code, p_pair=1, p_pin=wrong), 'PIN'); assert 'token' in call('join', p_code=code, p_pair=1, p_pin=pin)
for _ in range(10): call('join', p_code=code, p_pair=2, p_pin='x')
pin2 = [x for x in call('state', p_token=host)['pairs'] if x['pair'] == 2][0]['pin']; err(call('join', p_code=code, p_pair=2, p_pin=pin2), 'BLOCKED')   # guessing stops even the right PIN, until the host frees the pair
assert [('pin' in x) for x in call('state', p_token=t[1])['pairs']] == [True] + [False] * 5
# member numbers: one name at a time, only the host sets the list, and not without limit
assert not look['members']; err(call('member', p_code=code, p_number=7), 'CODE'); err(call('host', p_token=t[3], p_do='members', p_data={'7': 'x'}), 'HOST'); err(call('host', p_token=host, p_do='members', p_data=[1]), 'BIG')
assert call('host', p_token=host, p_do='members', p_data={'7': 'Ann  Tan', '8': 'Bob Lim'}) == {'ok': True}; x = call('look', p_code=code); assert x['members'] and 'Tan' not in json.dumps(x)
assert call('member', p_code=code.lower(), p_number=7) == {'name': 'Ann Tan'}; err(call('member', p_code=code, p_number=9), 'MEMBER'); x = call('state', p_token=host); assert x['members'] and 'Lim' not in json.dumps(x)
for _ in range(298): call('member', p_code=code, p_number=1)
err(call('member', p_code=code, p_number=7), 'LOOKS'); call('host', p_token=host, p_do='members', p_data={'7': 'Ann Tan'}); err(call('member', p_code=code, p_number=7), 'LOOKS')
# the host on another device. Only the host sees the PIN, and guessing it stops for a while.
hp = made['pin']; assert len(hp) == 6 and call('state', p_token=host)['hostpin'] == hp and hp not in json.dumps(call('state', p_token=t[3])) and 'hostpin' not in json.dumps(look)
err(call('back', p_code=code, p_pin='x'), 'PIN'); err(call('back', p_code=code, p_pin=None), 'PIN'); err(call('back', p_code='NOPE22', p_pin=hp), 'CODE'); h2 = call('back', p_code=code.lower(), p_pin=f' {hp} ')['token']
assert call('state', p_token=h2)['me'] == 0 and call('state', p_token=host)['me'] == 0 and call('host', p_token=h2, p_do='free', p_data={'pair': 5}) == {'ok': True}; err(call('score', p_token=h2, p_round=1, p_board=1, p_result=NT()), 'LATE')
for _ in range(10): err(call('back', p_code=code, p_pin='000'), 'PIN')
err(call('back', p_code=code, p_pin=hp), 'WAIT'); assert call('state', p_token=h2)['me'] == 0
# nothing before the start
g1 = P['rounds'][0]['games']; err(call('score', p_token=t[3], p_round=1, p_board=1, p_result=NT()), 'LATE'); err(call('host', p_token=t[3], p_do='start'), 'HOST'); err(call('state', p_token='guess'), 'GONE')
call('host', p_token=host, p_do='start'); s = call('state', p_token=t[3]); assert s['round'] == 1 and s['hands'] == {} and s['dealt'] == 20
assert call('state', p_token=t[3], p_version=s['v']) == {'v': s['v']}
# scores: only real ones, only at your own table, only for boards you have
b = g1[1]['boards'][0]; ns, ew = g1[1]['ns'], g1[1]['ew']; assert (ns, ew) == (3, 1)
for bad in [{}, {'np': False}, {'pass': True, 'x': 1}, {**NT(), 'level': 8}, {**NT(), 'tricks': 14}, {**NT(), 'by': 'X'}, {**NT(), 'lead': '<b>'}, {**NT(), 'extra': 1}, [1]]: err(call('score', p_token=t[3], p_round=1, p_board=b, p_result=bad), 'SCORE')
err(call('score', p_token=t[3], p_round=1, p_board=g1[0]['boards'][0], p_result=NT()), 'BOARD'); err(call('score', p_token=t[3], p_round=2, p_board=b, p_result=NT()), 'LATE')
call('score', p_token=t[3], p_round=1, p_board=b, p_result=NT()); assert call('state', p_token=t[2])['scores'] == [] and len(call('state', p_token=t[1])['scores']) == 1
err(call('agree', p_token=t[3], p_round=1, p_board=b, p_result=NT(), p_yes=True), 'OTHER'); err(call('agree', p_token=t[3], p_round=1, p_board=b, p_result=NT(), p_yes=True, p_here=True), 'OTHER')   # the others have a phone
err(call('agree', p_token=t[1], p_round=1, p_board=b, p_result=NT(t=10), p_yes=True), 'CHANGED'); err(call('agree', p_token=t[2], p_round=1, p_board=b, p_result=NT(), p_yes=True), 'BOARD')
call('agree', p_token=t[1], p_round=1, p_board=b, p_result=NT(), p_yes=False); assert call('state', p_token=t[3])['scores'][0]['queried']
call('score', p_token=t[3], p_round=1, p_board=b, p_result=NT(t=8)); x = call('state', p_token=t[1])['scores'][0]; assert not x['queried'] and not x['agreed']
# play round 1. Pair 5 has no phone, so its opponents settle on theirs.
def play(r, skip=()):
    for g in P['rounds'][r - 1]['games']:
        for b in g['boards']:
            if b in skip: continue
            a, o = (g['ns'], g['ew']) if g['ns'] != 5 else (g['ew'], g['ns']); assert call('score', p_token=t[a], p_round=r, p_board=b, p_result=NT(t=7 + b % 5)) == {'ok': True}
            assert call('agree', p_token=t[a] if o == 5 else t[o], p_round=r, p_board=b, p_result=NT(t=7 + b % 5), p_yes=True, p_here=o == 5) == {'ok': True}
last = g1[2]['boards'][-1]; play(1, [last]); s = call('state', p_token=t[3]); assert s['round'] == 1 and s['hands'] == {}, 'hands stay shut while one table is still playing'
assert [x['done'] for x in s['tables']] == [4, 4, 3]; play(1, [b for g in g1 for b in g['boards'] if b != last])
s = call('state', p_token=t[3]); assert s['round'] == 2 and sorted(map(int, s['hands'])) == g1[1]['boards'], 'only the boards this pair has played'
assert all(3 in (x['ns'], x['ew']) for x in s['scores']); err(call('score', p_token=t[3], p_round=1, p_board=g1[1]['boards'][0], p_result=NT()), 'LATE')
# the host: corrects a locked score, can't touch the future, ends a round early
e = dict(round=1, table=2, board=g1[1]['boards'][0]); assert call('host', p_token=host, p_do='score', p_data={**e, 'result': {'pass': True}}) == {'ok': True}; assert call('state', p_token=t[1])['scores'][0]['result'] == {'pass': True}
err(call('host', p_token=host, p_do='score', p_data={'round': 4, 'table': 1, 'board': P['rounds'][3]['games'][0]['boards'][0], 'result': NT()}), 'BOARD'); err(call('host', p_token=host, p_do='score', p_data={**e, 'result': {'level': 9}}), 'SCORE')
err(call('host', p_token=host, p_do='next', p_data={'round': 1}), 'LATE'); assert call('host', p_token=host, p_do='next', p_data={'round': 2}) == {'ok': True}; assert call('state', p_token=t[3])['round'] == 3
call('host', p_token=host, p_do='free', p_data={'pair': 2}); err(call('state', p_token=t[2]), 'GONE'); t[2] = call('join', p_code=code, p_pair=2)['token']
# auctions: kept only if the host asks for them, and only if they lead to the score. They never stop a score or undo an agreement.
g3 = P['rounds'][2]['games']; gm = next(g for g in g3 if 3 in (g['ns'], g['ew'])); B = gm['boards'][0]; us, them = 3, gm['ew'] if gm['ns'] == 3 else gm['ns']; D = 'NESW'[(B - 1) % 4]; BID = '1N P 3N P P P'
mine = lambda who=3, rnd=3, brd=None: next(x for x in call('state', p_token=t[who] if who else host)['scores'] if x['round'] == rnd and x['board'] == (brd or B)); put = lambda c, res=None, who=3: call('score', p_token=t[who], p_round=3, p_board=B, p_result=res or NT(by=D), p_calls=c)
assert call('state', p_token=t[3])['bids'] is False and put(BID) == {'ok': True} and mine()['calls'] == ''
err(call('host', p_token=t[3], p_do='bids', p_data={'on': True}), 'HOST'); assert call('host', p_token=host, p_do='bids', p_data={'on': True}) == {'ok': True} and call('state', p_token=t[3])['bids'] is True
assert put(BID) == {'ok': True} and mine()['calls'] == BID
for bad in ['1N P 3N P P', '1N P 3N P P P P', '3N P 1N P P P', '1N P X 3N P P P', '1N P 3N X P P P', 'P 1N P 3N P P P', '<b>', 'P P P P', '1N  P 3N P P P', 'x' * 2000, None]: assert put(bad) == {'ok': True} and mine()['calls'] == '', bad
if them != 5:
    put(BID); call('agree', p_token=t[them], p_round=3, p_board=B, p_result=NT(by=D), p_yes=True); put('1N P 2C P 2D P 3N P P P', who=them); x = mine(); assert x['agreed'] and x['by'] == 3 and x['calls'].startswith('1N P 2C'), 'a new auction leaves the agreement alone'
    put(BID, NT(by=D, t=10)); assert not mine()['agreed'] and mine()['calls'] == BID; put('P P P P', {'pass': True}); assert mine()['calls'] == 'P P P P'; put(BID)
other = next(p for p in t if p not in (us, them)); assert all('calls' not in json.dumps(x) for x in call('state', p_token=t[other])['scores'] if x['board'] == B and x['round'] == 3)
e = dict(round=1, table=2, board=g1[1]['boards'][0]); d1 = 'NESW'[(e['board'] - 1) % 4]; assert call('host', p_token=host, p_do='score', p_data={**e, 'result': NT(by=d1), 'calls': BID}) == {'ok': True} and mine(0, 1, e['board'])['calls'] == BID
call('host', p_token=host, p_do='score', p_data={**e, 'result': {'pass': True}}); assert mine(0, 1, e['board'])['calls'] == ''
# to the end: then the code alone shows everything, and nobody can change it but the host
for r in (3, 4, 5): play(r)
s = call('state', p_token=t[3]); assert s['round'] == 6 and len(s['hands']) == 20 and {x['round'] for x in s['scores']} == {1, 3, 4, 5}; w = call('look', p_code=code); assert w['done'] and w['state']['me'] is None and len(w['state']['hands']) == 20 and 'pin' not in json.dumps(w)
err(call('score', p_token=t[3], p_round=5, p_board=17, p_result=NT()), 'LATE'); err(call('names', p_token=t[3], p_pair=1, p_a='x', p_b='y'), 'OTHER'); call('names', p_token=host, p_pair=1, p_a='x' * 99, p_b='y'); assert len(call('look', p_code=code)['pairs'][0]['a']) == 40
err(call('member', p_code=code, p_number=7), 'CODE')   # closed once the session is over
# plans that make no sense
def broken(f): q = json.loads(json.dumps(P)); f(q); err(call('create', p_title='', p_mode='mp', p_held='2027-01-02', p_plan=q), 'PLAN')
for f in [lambda q: q['rounds'].clear(), lambda q: q.update(pairs=3), lambda q: q['rounds'][0]['games'][0].update(ew=99), lambda q: q['rounds'][0]['games'][0].update(ew=1), lambda q: q['rounds'][1]['games'][0].update(boards=q['rounds'][0]['games'][0]['boards']), lambda q: q['rounds'][0].update(round=7), lambda q: q.pop('rounds'), lambda q: q['rounds'][0]['games'][0].update(boards=['x'])]: broken(f)
# the tables themselves are out of reach
for q in ['select * from rooms.room', 'select * from rooms.hand', 'select * from rooms.member', "select rooms.show(null, 0)", "select rooms.who('x')"]:
    try:
        with db.cursor() as c: c.execute(q); raise SystemExit('REACHABLE: ' + q)
    except psycopg2.errors.InsufficientPrivilege: pass
# every movement the planner can make is accepted
for o in [dict(entries=n) for n in range(4, 9)] + [dict(entries=n, kind='mitchell') for n in range(5, 9)] + [dict(entries=8, copies='each', kind='mitchell')] + [dict(type='teams', entries=n) for n in (2, 3, 4)]: assert 'code' in call('create', p_title='', p_mode='mp', p_held='2027-01-02', p_plan=plan(**o)), o
assert call('host', p_token=host, p_do='close') == {'ok': True}; err(call('look', p_code=code), 'CODE')
print('All good')

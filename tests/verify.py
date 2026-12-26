#!/usr/bin/env python3
"""The battery: every view by name, against a made-up policy whose answers are written down here.

    AUTH=user:pass APPLIANCE=http://127.0.0.1:11043 python3 tests/verify.py [--capture]

Install tests/policy-realm and this realm first. The policy's payments are the two CSV files in
tests/policy-realm/data, which this script serves on port 18931 while it runs, so the appliance has
to run on this machine. `--capture` writes the envelopes the page tests use.
"""
import base64, functools, http.server, json, os, pathlib, subprocess, sys, threading, time, urllib.error, urllib.request
here = pathlib.Path(__file__).resolve().parent
BASE = os.environ.get('APPLIANCE', 'http://127.0.0.1:11043').rstrip('/')
CREDS = os.environ.get('AUTH') or sys.exit('set AUTH=user:pass')
BUDGET_MS, P = 2000, 'payments-policy/'
fails = []

def check(ok, label, detail=''):
    print(('ok   ' if ok else 'FAIL ') + label + (f'  [{detail}]' if detail and not ok else ''), flush=True)
    if not ok: fails.append(label)

def run(name, /, **args):
    req = urllib.request.Request(f'{BASE}/api/v1/views/{name}/invoke', data=json.dumps({'args': args}).encode(), headers={
        'Content-Type': 'application/json', 'Authorization': 'Basic ' + base64.b64encode(CREDS.encode()).decode()})
    try: env = json.loads(urllib.request.urlopen(req, timeout=120).read())
    except urllib.error.HTTPError as e: env = {'status': 'FAILED', 'error': f'HTTP {e.code} {e.read().decode()[:300]}'}
    if env.get('status') == 'FAILED' or env.get('data') is None: check(False, f'{name} {args} answers', json.dumps(env)[:400])
    if '--capture' in sys.argv:
        (here / 'fixtures').mkdir(exist_ok=True)
        key = f'view:{name}:' + json.dumps(args, sort_keys=True, separators=(',', ':'))
        fixtures[key] = env
    return env.get('data') or [], env

fixtures = {}
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
try:
    csv = http.server.ThreadingHTTPServer(('127.0.0.1', 18931), functools.partial(Quiet, directory=here / 'policy-realm/data'))
    threading.Thread(target=csv.serve_forever, daemon=True).start()
except OSError: print('note: port 18931 is in use; taking it to be these files')

subprocess.run([sys.executable, here / 'how_it_works.py'], check=True)
paid, _ = run('PolicyPayments', holder='over')
check([r['payment'] for r in paid] == ['p1', 'p2'], 'the policy realm answers', str(paid))

for _ in range(30): # the examples are tried once somebody asks
    rows, env = run('RequirementStatus', days=7)
    if any(r['tested'] == 'tested' for r in rows): break
    time.sleep(1)
mine = {r['id']: r for r in rows if r['realm'] == 'payments-policy'}
want = {'limit': 'broken', 'positive': 'tested', 'least': 'failing', 'listed': 'built', 'notice': 'partial', 'balance': 'outdated', 'approval': 'missing', 'weekend': 'question'}
got = {k: r['state'] for k, r in mine.items()}
check(got == want, 'RequirementStatus gives each requirement its state', str(got))
check({r['title'] for r in mine.values()} == {'Payments policy'}, 'and its document by title', str({r['title'] for r in mine.values()}))
check(mine['notice']['missing'] == ['action'] and mine['balance']['outdated'] == ['PolicyBalances'], 'and what it lacks, or what is older than its words')
check({k: (r['tested'], r['notAgreed']) for k, r in mine.items() if r['notAgreed'] or r['tested'] != 'untested'} == {'limit': ('tested', 2), 'positive': ('tested', 0), 'least': ('failing', 1)}, 'and how its examples come out, and how many nobody agreed to', str({k: (r['tested'], r['notAgreed']) for k, r in mine.items()}))
then, _ = run('RequirementStatus', days=0)
check(next(r['state'] for r in then if r['key'] == P + 'limit') == 'tested', 'days=0 looks at no rule runs')

src, _ = run('RequirementSource', key=P + 'limit')
check(len(src) == 1 and src[0]['sections'][0]['title'] == 'Limits' and [d['link'] for d in src[0]['decisions']] == ['serves'], 'RequirementSource: section and decision', str(src)[:300])
src, _ = run('RequirementSource', key=P + 'approval')
check(src[0]['criteria'][0]['id'] == 'approval/new' and src[0]['issues'] == ['github.com/acme/bank#12'] and src[0]['decisions'] == [], 'RequirementSource: criterion and issue', str(src)[:300])
check(run('RequirementSource', key='payments-policy/nothing')[0] == [], 'RequirementSource: no such requirement, no row')

broke, _ = run('RequirementBreaks', key=P + 'limit', days=7)
check(broke and all(b['records'] == ['p1'] and '900' in str(b['because']) for b in broke), 'RequirementBreaks names the payment and why', str(broke)[:300])
check(broke and len(broke) == min(20, mine['limit']['breaks']) and broke[0]['at'] == mine['limit']['lastBroken'], 'and agrees with RequirementStatus on how many and when last')
check(len(run('RequirementBreaks', key=P + 'limit', days=7, limit=1)[0]) == 1 and run('RequirementBreaks', key=P + 'limit', days=0)[0] == [], 'and keeps to limit and days')
check(run('RequirementBreaks', key=P + 'approval', days=7)[0] == [], 'and is empty for a requirement no rule carries out')
for k in set(want) - {'limit', 'approval'}: run('RequirementSource', key=P + k); run('RequirementParts', key=P + k); run('RequirementExamples', key=P + k); run('RequirementBreaks', key=P + k, days=7)

shown, _ = run('RequirementExamples', key=P + 'limit')
check([(e['name'], e['breaks'], e['broken'], e['outcome'], e['agreed']) for e in shown] == [('exactly 20%', [], [], 'passed', False), ('just over', ['p1'], ['p1'], 'passed', False)] and json.loads(shown[0]['records'])['Payment'][0]['amount'] == 200, 'RequirementExamples: at the limit and over it', str(shown))
shown, _ = run('RequirementExamples', key=P + 'least')
check([(e['outcome'], e['broken']) for e in shown] == [('failed', [])] and 'P1 should be found' in shown[0]['problem'], 'RequirementExamples: one the rule gets wrong, and how', str(shown))
shown, _ = run('RequirementExamples', key=P + 'positive')
check([(e['agreed'], e['agreedBy'], e['agreedOn']) for e in shown] == [(True, 'the finance lead', '2026-06-01')], 'RequirementExamples: who agreed, and when', str(shown))
check(run('RequirementExamples', key=P + 'approval')[0] == [], 'RequirementExamples: a criterion with none, no row')
parts, _ = run('RequirementParts', key=P + 'limit')
check([(p['kind'], p['name'], p['language'], p['file']) for p in parts] == [('ConfigRule', 'too_large', 'prolog', 'functions/checks.pl')] and 'X > 0.2 * B' in parts[0]['code'], 'RequirementParts: a rule and its code', str(parts))
parts, _ = run('RequirementParts', key=P + 'listed')
check([(p['kind'], p['name'], p['file'], p['line']) for p in parts] == [('ConfigView', 'PolicyPayments', 'views/payments.yml', 1)] and 'MADE_PAYMENT' in parts[0]['code'], 'RequirementParts: a view and its Cypher', str(parts))
check(run('RequirementParts', key=P + 'approval')[0] == [], 'RequirementParts: nothing carries it out, no row')
check(len(run('RequirementBuilders')[0]) == 1, 'RequirementBuilders: one door')
parts = [(p['kind'], p['name']) for p in run('PartsNobodyAskedFor')[0] if p['realm'] == 'payments-policy']
check(parts == [('ConfigType', 'Account'), ('ConfigType', 'Payment')], 'PartsNobodyAskedFor: the two types no requirement names', str(parts))

OURS = ('payments-policy', 'requirements')
def ours(name, keep, /, **args): # the realms these tests know, whatever else the world has installed
    rows, env = run(name, **args); env['data'] = rows = [r for r in rows if keep(r)]
    return rows
types = {t['name']: t for t in ours('LayerEntities', lambda t: t['system'] or t['realm'] in OURS, system=True)}
check({k: t['realm'] for k, t in types.items() if not t['system']} == {'Payment': 'payments-policy', 'Account': 'payments-policy'}, 'LayerEntities: the realm of each', str([k for k in types if not types[k]['system']]))
check({'AssistantUser', 'Person', 'ConfigType', 'ConfigRule'} <= set(types), 'LayerEntities: what is built in, the schema of the world among it')
check(not [t for t in ours('LayerEntities', lambda t: t['system'] or t['realm'] in OURS) if t['system']], 'LayerEntities: and none of that unless asked for')
ties = {r['key']: r for r in ours('LayerRelationships', lambda r: r['from'] in types and r['to'] in types, system=True)}
check({k: (r['producers'], r['realm']) for k, r in ties.items() if r['to'] in ('Payment', 'Account')} == {'(AssistantUser)-[:MADE_PAYMENT]->(Payment)': (['payments'], 'payments-policy'), '(Payment)-[:FROM]->(Account)': (['accounts'], 'payments-policy')}, 'LayerRelationships: what leads to a payment and to an account, and what fetches each', str([k for k in ties if 'Payment' in k]))
check(ties['(ConfigType)-[:HAS_RELATIONSHIP]->(ConfigRelationship)']['name'] == 'HAS_RELATIONSHIP', 'LayerRelationships: the schema is in the schema')
built = {(p['kind'], p['name']): p for p in ours('LayerParts', lambda p: p['realm'] in OURS)}
rule, view, page = built['ConfigRule', 'too_large'], built['ConfigView', 'PolicyPayments'], built['ConfigApp', 'layer.html']
check(set(rule['reads']) == {'Payment', 'Account', 'Payment.amount', 'Account.balance', '(Payment)-[:FROM]->(Account)'} and rule['implements'] == [P + 'limit'], 'LayerParts: what a rule reads and what it is for', str(rule))
check({'Payment.amount', 'Account.balance', '(AssistantUser)-[:MADE_PAYMENT]->(Payment)'} <= set(view['reads']) and 'Payment.account' not in view['reads'], 'LayerParts: what a view reads, and not what it does not', str(view))
check(set(page['uses']) == {'LayerEntities', 'LayerRelationships', 'LayerParts', 'LayerEntity', 'LayerPart', 'RequirementStatus'}, 'LayerParts: the map is on the map, over its views', str(page['uses']))
about, _ = run('LayerEntity', name='Payment')
check(len(about) == 1 and {p['name']: p['identity'] for p in about[0]['properties']} == {'id': True, 'account': False, 'amount': False} and about[0]['methods'] == [] and about[0]['file'] == 'types/bank.yml', 'LayerEntity: its properties and where it is written', str(about)[:300])
run('LayerEntity', name='Account'); run('LayerEntity', name='ConfigType')
check(run('LayerEntity', name='Nothing')[0] == [], 'LayerEntity: no such entity, no row')
for p in (rule, view, page, built['ConfigView', 'LayerParts']): shown, _ = run('LayerPart', kind=p['kind'], id=p['id']); check(len(shown) == 1 and shown[0]['name'] == p['name'], f"LayerPart: {p['name']}", str(shown)[:200])
check('0.2 * B' in run('LayerPart', kind='ConfigRule', id=rule['id'])[0][0]['code'], 'LayerPart: the code of a rule')
if '--capture' in sys.argv: (here / 'fixtures/envelopes.json').write_text(json.dumps(fixtures, indent=1))
ms = max(int(run(n, **a)[1].get('cost', {}).get('ms') or 0) for n, a in (('RequirementStatus', {'days': 7}), ('RequirementBuilders', {}), ('PartsNobodyAskedFor', {}), ('LayerEntities', {'system': True}), ('LayerRelationships', {'system': True}), ('LayerParts', {})))
check(ms <= BUDGET_MS, f'the first paint is within {BUDGET_MS} ms', f'{ms} ms')
if fails: sys.exit(f'{len(fails)} check(s) FAILED')
print('ALL CHECKS PASS')

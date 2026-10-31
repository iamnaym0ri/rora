"""Offline checks only. Never runs phone helpers or performs an application request."""
import pathlib,json,ast,hashlib,subprocess,collections
E=pathlib.Path(__file__).resolve().parent;P=E.parent.parent
for f in E.glob('*.json'):json.loads(f.read_text())
for f in E.glob('*.py'):ast.parse(f.read_text())
v=json.loads((P/'findings.json').read_text());assert len(v)==18 and len({x['id'] for x in v})==18
required={'id','workstream','surface','title','criterion','severity','evidence','status','supersedes','proposed_fix','owner_decision_needed'}
for x in v:assert required<=x.keys() and x['criterion'] and x['evidence'] and x['severity'] in ['P0','P1','P2','P3']
assert not any(x['id']=='PS-STORE-IOS-715' for x in v)
counts={s:dict(collections.Counter(x['severity'] for x in v if x['status']==s)) for s in sorted({x['status'] for x in v})}
assert counts=={'duplicate':{'P1':1},'fixed-unverified':{'P0':2,'P1':4},'open':{'P0':1,'P1':3,'P2':7}},counts
b=json.loads((E/'before-preservation.json').read_text());a=json.loads((E/'after-preservation.json').read_text());m={x['key']:x for x in a['rows']}
assert all(m.get(x['key'])==x for x in b['rows'])
assert [x['key'] for x in a['rows'] if x['key'] not in {r['key'] for r in b['rows']}]==['draft:showcase:1:215:new']
assert a['account']==b['account']==28 and a['entry']==b['entry'] and a['push']==b['push']
assert a['durable']['matchesWorking'] and a['durable']['hash']==a['journalHash']
assert a['path']=='/main/feed' and a['focus']=='BODY' and a['dialogs']==0
assert json.loads((E/'installed-assets.json').read_text())['matching']==152
assert json.loads((E/'unsend-reopened-status.json').read_text())['target337Present']
media=json.loads((E/'media-outcome-read.json').read_text());assert media['worksCount']==2 and media['ownTestWorks']==[]
assert media['draft']['uploadId']=='ca58256e-0edb-4d0f-9c3c-009accc9efe6' and not media['draft']['attemptPresent'] and media['draft']['stagedMedia'] is None
assert hashlib.sha256((E/'sweep-test-colours.png').read_bytes()).hexdigest()==json.loads((E/'fixture.json').read_text())['sha256']
events=[json.loads(l) for l in (E/'native-events.jsonl').read_text().splitlines()]
last=None;actions=[]
for x in events:
 if 'target' in x:last=x['target']
 if 'nativeTap' in x:
  assert last and last['ok'] and not last['disabled'];actions.append(last)
assert len([t for t in actions if t['label']=='Confirm: Unsend for everyone'])==1
assert len([t for t in actions if t['label']=='Publish work'])==1
n=[json.loads(l) for l in (E/'network.jsonl').read_text().splitlines()]
assert len([x for x in n if x['path']=='/verses/215/showcase/media' and x.get('phase')=='sent'])==1
assert any(x['path']=='/verses/215/showcase/media' and x.get('failed') and x.get('cancelled') for x in n)
assert not any(x['path']=='/verses/215/showcase/works' and x['method']=='POST' for x in n)
for f in ['rora-frontend/vercel.json','rora-landing/vercel.json','rora-waitlist/vercel.json']:assert json.loads(pathlib.Path(f).read_text())['git']['deploymentEnabled'] is False
fixture=(E/'lifecycle-fixture.txt').read_text();assert '# pass 4' in fixture and '# fail 0' in fixture
result={'checks':'JSON/schema/AST;18finding counts;715excluded;152assets;4originalrows exact plus1known draft;working/durable;oneunsend/onepublish;noobservedworkPOST;fixture4/4;threeguards','states':counts,'nativeTaps':len(actions),'cleanupComplete':False}
(E/'offline-checks.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))

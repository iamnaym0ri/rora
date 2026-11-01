"""Verify recorded release evidence only; no device or network operations."""
from pathlib import Path
import json,ast,hashlib
E=Path(__file__).resolve().parent
for p in E.glob('*.py'):ast.parse(p.read_text())
for p in E.glob('*.json'):json.loads(p.read_text())
v=json.loads((E/'verification.json').read_text())
b=json.loads((E/'before-preservation.json').read_text());a=json.loads((E/'after-preservation.json').read_text())
fields=['account','journalHash','rows','durable','push','entry','origin','counts']
assert all(a[k]==b[k] for k in fields)
assert v['preservation']['equalFields']==fields
assert a['counts']=={'drafts':2,'actions':3,'mutations':0}
assert a['path']=='/main/feed' and a['focus']=='BODY' and a['dialogs']==0
assets=json.loads((E/'installed-assets.json').read_text());assert assets['count']==assets['matching']==152
requests=[json.loads(x) for x in (E/'network.jsonl').read_text().splitlines()]
assert sum(r.get('path')=='/verses/aesthetic/posts/create' and r.get('phase')=='sent' for r in requests)==1
assert not any(r.get('method')=='DELETE' for r in requests)
assert v['upload']['attempts']==1 and v['upload']['resends']==0
assert v['upload']['httpStatus']==400 and v['upload']['postId'] is None and v['upload']['uploadId'] is None
h=v['healthAfter']['knownContent'];assert h['lastErrorReason']=='http_401' and h['window']['scans']==1 and h['holds']['matcher_error']==1 and h['window']['successRate']==0
assert hashlib.sha256((E/'sweep-test-colours.png').read_bytes()).hexdigest()==v['upload']['file']['sha256']
assert json.loads((E/'discard-after.json').read_text())['newDraftPresent'] is False
absence=json.loads((E/'own-posts-absence.json').read_text());assert absence['status']==200 and absence['tagged']==[]
s=json.loads((E/'automation-stopped.json').read_text());assert s['status']['runner_pid'] is None and s['status']['wda'] is None and s['lock']['holder'] is None
assert all(x is None for x in s['status']['forwards'].values())
print(json.dumps({'recordedEvidence':'consistent','liveUploadVerdict':'failed;owner/provider401','preservation':'exact','assets':'152/152','nativeCleanup':'complete','replays':0,'deviceNetworkCallsByThisVerifier':0}))

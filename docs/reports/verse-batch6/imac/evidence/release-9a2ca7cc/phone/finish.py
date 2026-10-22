from phone import *
import phone
from capture import snapshot
phone.ALLOW_LIVE=True
assert read('return location.pathname;')=='/main/verses'
tap(label('Feed'));time.sleep(.5)
snapshot('final-feed')
v=read((E/'preservation.js').read_text());(E/'preservation-after.json').write_text(json.dumps(v,indent=2))
a=json.loads((E/'preservation-preinstall.json').read_text());checks={k:a[k]==v[k] for k in ['account','counts','rows','journalHash','durable','push']}
checks.update({'signedIn':v['account']==28 and v['meStatus']==200,'durableMatches':v['durable']['matchesWorking'],'safeFeed':v['path']=='/main/feed' and v['dialogs']==0,'keyboardOff':v['viewport']['height']==v['viewport']['vvHeight'] and v['viewport']['offsetTop']==0,'ordinary':v['origin']=='capacitor://app.rorasocial.com'})
receipt={'source':'9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc','beforeAt':a['at'],'afterAt':v['at'],'checks':checks,'allPass':all(checks.values()),'counts':v['counts'],'rowsRetained':len(v['rows']),'journalHash':v['journalHash'],'entry':v['entry']}
(E/'preservation-receipt.json').write_text(json.dumps(receipt,indent=2));print(json.dumps(receipt));assert all(checks.values())

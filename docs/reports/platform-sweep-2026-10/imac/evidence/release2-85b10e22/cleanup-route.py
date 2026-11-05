from phone import *
p=json.loads((E/'post3491-status.json').read_text());assert p['id']==3491 and p['account']==28 and p['caption']=='[sweep-test] iPhone Release 2 20261031'
tap(label('Back to profile'))
d=read("""const destination='/verse/aesthetics/feed/item?postId=3491';history.pushState({},'',destination);dispatchEvent(new PopStateEvent('popstate',{state:{}}));return {at:new Date().toISOString(),method:'Inspector same-origin route setup for exact owned test post cleanup; not navigation proof',destination};""");(E/'cleanup-route-setup.json').write_text(json.dumps(d,indent=2)+'\n');print(json.dumps(d))

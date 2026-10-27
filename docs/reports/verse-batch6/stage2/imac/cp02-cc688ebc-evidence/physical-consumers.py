from cpflow import *
setup('recipe=hub&page=accessProduction');tap(label('Withdraw channel access for Jordan'));tap(text('Withdraw access'));time.sleep(.4)
v=capture('access-production-unavailable');p=saveproof('access-production-unavailable');assert 'Access couldn’t be confirmed.' in v['body'] and len(p['operations'])==1
# The failed exact read keeps the operation. A new explicit read settles it.
tap(label('Retry channel access'));v=capture('access-production-confirmed');p=saveproof('access-production-final');assert 'Channel access is withdrawn.' in v['body'] and not p['operations']
r=[x for x in p['requests']if x['url']=='/verses/71/channels/1004/grants/11'];assert [x['method']for x in r]==['delete','get','get'] and not p['blocked']
setup('recipe=reader&variant=unknown&page=role');tap(selector('input[aria-label="Role name"]'));type_text('X');dismiss();tap(text('Save'));tap(text('Check status'));v=capture('role-scoped-receipt');p=saveproof('role-scoped-receipt');assert 'Saved. HelperX can manage shared resources. 3 people have this role.' in v['body'] and not p['operations'] and not p['blocked']
# Verify the actually-installed corrected fixture in bounded read batches.
m=json.loads((E/'fixture-bundled-assets.json').read_text())['files'];results=[]
for i in range(0,len(m),12):
 chunk=dict(list(m.items())[i:i+12]);r=read('const m='+json.dumps(chunk)+";return {origin:location.origin,fixture:!!window.__CP02_FIXTURE__,results:await Promise.all(Object.entries(m).map(async([p,h])=>{const r=await fetch('/'+p);const a=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))).map(x=>x.toString(16).padStart(2,'0')).join('');return {path:p,hash:a,ok:r.ok&&a===h}}))};")
 assert r['origin']=='capacitor://b6-reader-fixture.local' and r['fixture'];results.extend(r['results']);assert all(x['ok']for x in r['results'])
(E/'fixture-installed-assets.json').write_text(json.dumps({'count':len(results),'matching':sum(x['ok']for x in results),'results':results},indent=2))
print('fixture assets',len(results),flush=True)

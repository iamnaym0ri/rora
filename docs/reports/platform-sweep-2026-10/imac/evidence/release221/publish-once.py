from phone import *
marker=E/'publish-attempt.json'
assert not marker.exists(), 'Already attempted; status/reconcile only, never retry'
v=read("return {at:new Date().toISOString(),path:location.pathname,caption:document.querySelector('[data-role=composer-caption]')?.value,visibility:document.querySelector('[data-role=visibility-value]')?.textContent,media:document.querySelectorAll('[data-role=media-tile]').length,error:document.querySelector('[data-role=composer-upload-error]')?.textContent};")
assert v['path']=='/verse/aesthetics/compose' and v['caption']=='[sweep-test] iPhone R2.1 20261101' and v['visibility']=='Only me' and v['media']==1 and not v.get('error'),v
h=read("const r=await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(15000)});const h=await r.json();const m=await fetch('https://api.rorasocial.com/rora/main/me',{credentials:'include',signal:AbortSignal.timeout(15000)});const me=await m.json();return {at:new Date().toISOString(),healthStatus:r.status,deployedSha:h.deployedSha,status:h.status,knownContentReady:h.knownContent?.ready,meStatus:m.status,account:me.id??me.user?.id??me.userId};")
assert h['deployedSha']=='e298456f4e6fdee3d46066e6f6bc922e0e666d42' and h['healthStatus']==200 and h['account']==28 and h['meStatus']==200,h
(E/'health-before.json').write_text(json.dumps(h,indent=2)+'\n')
marker.write_text(json.dumps({'account':28,'release':h['deployedSha'],'intent':'ONE native Post, retained 722 caption/private settings plus newly generated two-colour PNG','before':v,'hostStartedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()},indent=2)+'\n')
started=time.monotonic();tap(selector('[data-role=composer-publish]'))
for n in range(190):
 v=read("return {at:new Date().toISOString(),path:location.pathname,publish:document.querySelector('[data-role=composer-publish]')?.textContent,error:document.querySelector('[data-role=composer-upload-error]')?.textContent,review:document.querySelector('[data-role=composer-edit-review]')?.textContent};")
 v['hostElapsedSeconds']=round(time.monotonic()-started,3)
 if v['path']!='/verse/aesthetics/compose' or v.get('error') or v.get('review'):break
 if n%20==0:print(json.dumps({'pendingAt':v['at'],'hostElapsedSeconds':v['hostElapsedSeconds']}),flush=True)
 time.sleep(1)
(E/'publish-outcome.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v),flush=True)
run(I,'screenshot',str(A/'private/publish-outcome.png'))

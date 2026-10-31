from phone import *
marker=E/'publish-attempt.json'
assert not marker.exists(),'Already attempted: reconcile only'
v=read("return {at:new Date().toISOString(),path:location.pathname,caption:document.querySelector('[data-role=composer-caption]')?.value,visibility:document.querySelector('[data-role=visibility-value]')?.textContent,media:document.querySelectorAll('[data-role=media-tile]').length};")
assert v['path']=='/verse/aesthetics/compose' and v['caption']=='[sweep-test] iPhone Release 1 benign upload 20261029' and v['visibility']=='Only me' and v['media']==1,v
h=json.loads(subprocess.check_output(['curl','--fail','--silent','--show-error','https://api.rorasocial.com/health']))
assert h['deployedSha']=='662e3cf2f48468b657189c424bf9c95a12ab5f41'
(E/'health-before.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'deployedSha':h['deployedSha'],'status':h['status'],'knownContent':h['knownContent']},indent=2)+'\n')
marker.write_text(json.dumps({'account':28,'release':h['deployedSha'],'intent':'ONE native Post, benign two-colour PNG, private Aesthetic Verse post','before':v},indent=2)+'\n')
tap(selector('[data-role=composer-publish]'))
for n in range(35):
 v=read("return {at:new Date().toISOString(),path:location.pathname,publish:document.querySelector('[data-role=composer-publish]')?.textContent,error:document.querySelector('[data-role=composer-upload-error]')?.textContent,review:document.querySelector('[data-role=composer-edit-review]')?.textContent};")
 if v['path']!='/verse/aesthetics/compose' or v.get('error') or v.get('review'):break
 time.sleep(1)
(E/'publish-outcome.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v));run(I,'screenshot',str(A/'private/publish-outcome.png'))

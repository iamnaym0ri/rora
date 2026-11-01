from phone import *
assert not (E/'publish-attempt.json').exists(),'Inspect persisted outcome; never replay blindly'
assert read('return document.querySelector("#sw-compose-title")?.value==="[sweep-test] iPhone media audit 20261029"&&document.querySelector("#sw-compose-file")?.files[0]?.name==="sweep-test-colours.png";')
def locate(expr):
 for _ in range(4):
  try:return tap(expr,False)
  except Exception as e:
   if str(e)!='Target not reached':raise
 raise Exception('No reachable control; no submit')
member='[...document.querySelectorAll("button[role=radio]")].find(e=>e.textContent.trim()==="Members")'
locate(member);tap(member)
pub=selector('button[aria-label="Publish work"]')
locate(pub)
(E/'publish-attempt.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':28,'verseId':215,'visibility':'members','nativePublishAttempts':1,'fixture':'sweep-test-colours.png'},indent=2)+'\n')
tap(pub)
for _ in range(24):
 v=read('return {at:new Date().toISOString(),composer:!!document.querySelector("#sw-compose-title"),error:document.querySelector("#sw-compose-error")?.textContent||null,busy:!!document.querySelector(".sw-compose button[disabled] .lucide-loader-circle"),headings:[...document.querySelectorAll("h1")].map(e=>e.textContent)};')
 if v['error'] or not v['composer']:break
 time.sleep(.5)
(E/'publish-outcome.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v));print(json.dumps(inspect()))

from phone import *
# One native submission only. Never replay if its outcome is unknown.
assert not (E/'report-submitted.json').exists(), 'Already attempted; inspect receipt first'
assert read('return document.querySelector("#rora-report-title")?.textContent==="Report";')
tap(selector('input[name="rora-report-reason"][value="spam"]'))
tap(selector('textarea[placeholder="Add context for the reviewer"]'))
assert read('return document.activeElement?.getAttribute("placeholder")==="Add context for the reviewer"&&document.activeElement.value.length===0;')
run(I,'screenshot',str(A/'private/report-pre-type.png'))
run(I,'type','[sweep-test] Owner-controlled portal action pass. Account 28 reports account 30 test message 336; neutral spam reason only.')
v=read('return {reason:document.querySelector("input[name=rora-report-reason]:checked")?.value,chars:document.querySelector("textarea[placeholder=\\"Add context for the reviewer\\"]")?.value.length,prefix:document.querySelector("textarea[placeholder=\\"Add context for the reviewer\\"]")?.value.startsWith("[sweep-test]")};')
assert v['reason']=='spam' and v['prefix'] and v['chars']>20,v
run(I,'dismiss-keyboard')
(E/'report-submitted.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':28,'counterparty':30,'targetMessageId':336,'thread':2,'reason':'spam','submissionAttempt':'one native tap','outcome':'pending receipt'},indent=2)+'\n')
tap('document.querySelector(".rora-mod-foot button")')
# Keep the passive Inspector session alive until the normal UI settles.
for _ in range(20):
 v=read('return {at:new Date().toISOString(),reportOpen:!!document.querySelector("#rora-report-title"),error:document.querySelector(".rora-mod-error")?.textContent,feedback:[...document.querySelectorAll("[role=status],[role=alert]")].map(e=>e.textContent).filter(x=>/report/i.test(x))};')
 if not v['reportOpen'] or v.get('error'):break
 time.sleep(.5)
(E/'report-outcome.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v));time.sleep(.5)

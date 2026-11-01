from phone import *
assert not (E/'unsend-attempt.json').exists(), 'The cleared second attempt is single-use'
assert read('return document.querySelector(\'[data-message-id="337"] .main-chat-text\')?.textContent.startsWith("[sweep-test]");')
(E/'unsend-attempt.json').write_text(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':28,'messageId':337,'threadId':2,'method':'native Confirm: Unsend for everyone','attemptOverall':2,'allowance':'coordinator-cleared one additional attempt'},indent=2)+'\n')
tap(selector('[data-message-id="337"] button[aria-label="Confirm: Unsend for everyone"]'))
for _ in range(16):
 if read('return !document.querySelector(\'[data-message-id="337"]\');'):break
 time.sleep(.5)
v=read('return {at:new Date().toISOString(),dom337Present:!!document.querySelector(\'[data-message-id="337"]\'),dialogs:[...document.querySelectorAll(\'[role="dialog"]\')].map(e=>e.textContent.trim()),path:location.pathname};')
(E/'unsend-outcome.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))

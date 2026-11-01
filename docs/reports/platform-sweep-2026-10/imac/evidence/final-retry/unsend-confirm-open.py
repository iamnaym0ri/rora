from phone import *
tap('[...document.querySelectorAll(\'[data-message-id="337"] button\')].find(e=>e.textContent.trim()==="Unsend for everyone")')
v=read('return {at:new Date().toISOString(),targetPresent:!!document.querySelector(\'[data-message-id="337"]\'),confirmLabel:document.querySelector(\'[data-message-id="337"] button[aria-label="Confirm: Unsend for everyone"]\')?.getAttribute("aria-label")};')
(E/'unsend-confirm-open.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))

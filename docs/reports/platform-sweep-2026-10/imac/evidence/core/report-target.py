from phone import *
assert read('return document.querySelector(\'[data-message-id="336"] .main-chat-text\')?.textContent.startsWith("[sweep-test]");')
tap(selector('[data-message-id="336"] summary[aria-label="Message actions"]'))
tap('[...document.querySelectorAll(\'[data-message-id="336"] button\')].find(e=>e.textContent.trim()==="Report message")')
v=read("return {at:new Date().toISOString(),title:document.querySelector('#rora-report-title')?.textContent,subject:document.querySelector('#rora-report-subject')?.textContent,checked:[...document.querySelectorAll('input[name=rora-report-reason]:checked')].map(e=>e.value),dialogs:document.querySelectorAll('[role=dialog]').length};")
(E/'report-open.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))

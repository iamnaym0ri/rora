from phone import *
assert read('return document.querySelector(\'[data-message-id="337"] .main-chat-text\')?.textContent.startsWith("[sweep-test]");')
tap(selector('[data-message-id="337"] .main-chat-text'))
tap(selector('[data-message-id="337"] summary[aria-label="Message actions"]'))
print(json.dumps(read('return {open:document.querySelector(\'[data-message-id="337"] details\')?.open,buttons:[...document.querySelectorAll(\'[data-message-id="337"] button\')].map(x=>({text:x.textContent.trim(),label:x.getAttribute("aria-label")}))};')))

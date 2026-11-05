from phone import *
tap("[...document.querySelectorAll('a')].find(e=>e.getAttribute('href')?.startsWith('/legal/upcoming?document=privacy')&&e.getBoundingClientRect().height)")
time.sleep(.6)
tap(selector('#backups-interim'),False)
d=read("return {at:new Date().toISOString(),path:location.pathname+location.search,notInEffect:document.body.innerText.includes('Not in effect'),privacyVersion:document.body.innerText.includes('2026-10-31.r9'),sectionText:document.querySelector('#backups-interim')?.innerText,sectionRect:document.querySelector('#backups-interim')?.getBoundingClientRect().toJSON(),interimIds:[...document.querySelectorAll('section[id]')].filter(e=>e.id.includes('interim')).map(e=>e.id),consentRequired:document.body.innerText.includes('No acknowledgement is required'),outer:scrollY};")
(E/'upcoming-notices.json').write_text(json.dumps(d,indent=2)+'\n');shot('upcoming-notices');print(json.dumps(d))

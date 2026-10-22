from phone import *
import phone
from live_capture import snapshot
phone.ALLOW_LIVE=True
assert read('return location.pathname;')=='/verse/music-verse/feed'
field=selector('input[aria-label="Search vibes"]')
primary="[...document.querySelectorAll('.block-aestheticDiscovery button')].find(e=>e.innerText==='Enter')"
snapshot('legacy-search-before',field,primary)
tap(field);time.sleep(.5)
snapshot('legacy-search-focused',field,primary)
dismiss()
snapshot('legacy-search-dismissed',field,primary)
tap(label('Open Verse menu'));time.sleep(.3)
v=read('return {at:new Date().toISOString(),path:location.pathname,buttons:[...document.querySelectorAll("button")].filter(e=>e.getBoundingClientRect().height&&!e.closest("[inert]")).map(e=>({label:e.getAttribute("aria-label"),text:e.innerText.slice(0,70)}))};')
(E/'legacy-menu.json').write_text(json.dumps(v,indent=2));print(json.dumps(v))

from phone import *
import phone
from live_capture import snapshot
phone.ALLOW_LIVE=True
assert read('return location.pathname;')=='/verse/aesthetics'
tap(label('Search the Aesthetic verse'));time.sleep(.6)
tap(selector('input[aria-label="Search aesthetics"]'));time.sleep(.6)
snapshot('aesthetic-search-focused',selector('input[aria-label="Search aesthetics"]'),label('Close search'))
dismiss()
snapshot('aesthetic-search-dismissed',selector('input[aria-label="Search aesthetics"]'),label('Close search'))
tap(label('Close search'))
tap(label('Compose'));time.sleep(.6)
tap(selector('#av-phone-composer-caption'));time.sleep(.6)
snapshot('aesthetic-compose-focused',selector('#av-phone-composer-caption'),selector('[data-role="composer-publish"]'))
dismiss()
snapshot('aesthetic-compose-dismissed',selector('#av-phone-composer-caption'),selector('[data-role="composer-publish"]'))
tap(label('Close composer'));time.sleep(.4)
assert not read('return !!document.querySelector("#av-phone-composer-caption");')
tap(label('Exit Aesthetic verse'));time.sleep(.5)
reset_bridge()
v=read('return {route:location.pathname,outer:scrollY,labels:[...document.querySelectorAll("button[aria-label]")].map(e=>e.getAttribute("aria-label")).filter(s=>s.includes("details for")||s.includes("Feed")),scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop};')
(E/'aesthetic-return.json').write_text(json.dumps(v,indent=2));print(json.dumps(v))

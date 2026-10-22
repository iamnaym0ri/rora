from phone import *
import phone
from capture import snapshot
phone.ALLOW_LIVE=True
assert read('return !!document.querySelector("#av-phone-composer-caption");')
assert read('return document.querySelector("#av-phone-composer-caption").value;')==''
tap(selector('#av-phone-composer-caption'));time.sleep(.3)
snapshot('compose-focused')
run(I,'screenshot',str(A/'private'/'pre-done-compose.png'))
dismiss()
v=snapshot('compose-dismissed');assert v['shell']['keyboardOpen']=='false' and v['bar']['hidden']=='true' and v['bar']['inert']
tap(label('Close composer'));time.sleep(.3)
v=snapshot('compose-closed');assert v['bar']['hidden']=='false'
tap(label('Exit Aesthetic verse'));reset_bridge();time.sleep(.3)
v=read('return {route:location.pathname,outer:scrollY,scroll:document.querySelector(".main-verses-mobile-stage")?.scrollTop};');(E/'main-return.json').write_text(json.dumps(v,indent=2));assert v['route']=='/main/verses'
tap(label('Feed'));time.sleep(.3)
snapshot('final-feed')

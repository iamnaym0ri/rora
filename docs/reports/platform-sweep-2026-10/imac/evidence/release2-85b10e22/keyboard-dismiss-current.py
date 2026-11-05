from phone import *
assert read("return document.querySelector('[data-role=composer-caption]')?.value;")=='[sweep-test] iPhone Release 2 20261031'
run(I,'screenshot',str(A/'private/keyboard-dismiss-before.png'))
active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10))['value']['bundleId'];assert active=='com.rorasocial.app'
v=run(I,'find','--label','selected');log({'nativeKeyboardAccessory':v});print(json.dumps(v))
assert len(v['elements'])==1
log({'nativeKeyboardAccessoryTap':run(I,'tap-element','--label','selected')})
print(json.dumps(read('return {at:new Date().toISOString(),vv:visualViewport.height,focus:document.activeElement.tagName};')))

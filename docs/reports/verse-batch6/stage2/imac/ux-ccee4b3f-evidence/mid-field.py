from phone import *
import phone
phone.ALLOW_LIVE=True
phone.log=lambda v: (A/'private/search-events.jsonl').open('a').write(json.dumps(v)+'\n')
v=read("const e=document.querySelector('[data-role=resource-search-input]');return {valueLength:e.value.length,name:e.getAttribute('aria-label'),parent:e.parentElement.tagName,expanded:document.querySelector('[data-role=resource-filter-open]').getAttribute('aria-expanded')};")
assert v['valueLength']==0 and v['expanded']=='false',v
p=tap(selector('[data-role=resource-search-input]'));time.sleep(.5)
shot('search-mid-field-focused')
after=read("return {focused:document.activeElement?.getAttribute('data-role'),keyboard:innerHeight-visualViewport.height,valueLength:document.querySelector('[data-role=resource-search-input]').value.length,outer:scrollY,expanded:document.querySelector('[data-role=resource-filter-open]').getAttribute('aria-expanded')};")
(E/'search-mid-field.json').write_text(json.dumps({'before':v,'nativeTarget':p,'after':after},indent=2)+'\n')
assert after['focused']=='resource-search-input' and after['keyboard']>0 and after['valueLength']==0 and after['expanded']=='false',after
shot('search-before-dismiss');assert run(I,'app-state')['state']==4
assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.rorasocial.app'
native=run(I,'dismiss-keyboard');time.sleep(.4)
end=read("return {keyboard:innerHeight-visualViewport.height,valueLength:document.querySelector('[data-role=resource-search-input]').value.length,outer:scrollY,expanded:document.querySelector('[data-role=resource-filter-open]').getAttribute('aria-expanded')};")
assert end['keyboard']==0 and end['valueLength']==0 and end['expanded']=='false',end
shot('search-mid-field-dismissed');(E/'search-mid-field.json').write_text(json.dumps({'before':v,'nativeTarget':p,'after':after,'nativeDismiss':native,'final':end},indent=2)+'\n')
print('Mid-field focus/dismiss PASS; no typing')

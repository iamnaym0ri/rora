from phone import *
assert read("return document.querySelector('[data-role=composer-caption]')?.value;")=='[sweep-test] iPhone R2.1 20261101'
tap(selector('[data-role=visibility-toggle]'));tap(selector('[data-role=visibility-option][data-value=private]'))
v=read("return {at:new Date().toISOString(),visibility:document.querySelector('[data-role=visibility-value]')?.textContent,caption:document.querySelector('[data-role=composer-caption]')?.value,media:document.querySelectorAll('[data-role=media-tile]').length};");assert v['visibility']=='Only me' and v['media']==1;(E/'upload-ready.json').write_text(json.dumps(v,indent=2)+'\n');print(json.dumps(v))

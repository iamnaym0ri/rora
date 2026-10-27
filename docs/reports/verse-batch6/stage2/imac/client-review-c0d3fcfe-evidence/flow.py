from phone import *
import phone

def scene(params):
 assert read("return location.origin==='capacitor://b6-reader-fixture.local';")
 log({'fixtureSetup':params,'notNavigationProof':True})
 read('setTimeout(()=>location.assign('+json.dumps('/?reset=1&'+params)+'),10);return true;')
 reset_bridge();phone._scale_value=None;time.sleep(.9)
 assert read('return !!(window.__B6_DEVICE_FIXTURE__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__);')
 read("document.querySelector('.cp09-launcher')?.remove();if(new URLSearchParams(location.search).has('family'))history.replaceState(history.state,'','/verse/71'+location.search);return true;")
 log({'fixtureLauncherRemoved':'test-only launcher occluded Hub menu at CSS200; no product change'})

def check(name,js):
 v=read(js);log({'assertion':name,'value':v});print(json.dumps({'check':name,'pass':bool(v)}),flush=True);return v

def snap(name):
 v=capture(name)
 assert v['outer']==0, 'Outer document panned '+name
 return v

def page(name):
 tap(selector('[data-section="'+name+'"]'));time.sleep(.2)

def open_command(query,id):
 tap(label('Open Verse menu'));command(query,id)

def fill(css,value):
 target=selector(css);tap(target)
 old=read('return ('+target+').value;')
 type_text('\b'*len(old)+value)

def receipts(name):
 v=read("return {full:window.__CP09_FULL__?.requests,base:window.__B6_DEVICE_FIXTURE__?.requests,cp04:window.__CP04_FIXTURE__?.requests,cp05:window.__CP05_FIXTURE__?.requests,cp0607:window.__CP0607_FIXTURE__?.requests,blocked:window.__B6_DEVICE_FIXTURE__?.blocked};")
 (E/(name+'-receipts.json')).write_text(json.dumps(v,indent=2));return v

def command(query,id):
 field=selector('[data-role="command-panel-input"]')
 tap(field)
 current=read('return ('+field+').value;')
 # Search is single-line; native deletion from its trailing position.

 if current:type_text('\b'*len(current))
 type_text(query)
 actual=read('return ('+field+').value;')
 if actual!=query:raise Exception('Native query edit differs: '+repr(actual))
 dismiss();tap(selector('[data-command-id="'+id+'"]'));time.sleep(.3)

def native_label(value):
 run(I,'screenshot',str(A/'private/native-picker-current.png'))
 run(I,'source','--out',str(A/'private/native-picker-tree.json'))
 targets=run(I,'find','--label',value);log({'nativePickerFreshTargets':targets})
 log({'nativePickerTap':run(I,'tap-element','--label',value)});time.sleep(.25)

row=lambda s:'[...document.querySelectorAll("button.cp-task-row")].find(e=>e.querySelector(".cp-task-row-label")?.textContent.trim()==='+json.dumps(s)+')'
def back_task():tap(selector('.cp-task-heading button[aria-label="Back"]'))

# Native modal isolation: a same-word background button may remain mounted/inert.
def text(s):return '[...document.querySelectorAll("button,[role=tab]")].find(e=>e.textContent.trim()==='+json.dumps(s)+'&&e.getBoundingClientRect().height&&!e.closest("[inert]"))'

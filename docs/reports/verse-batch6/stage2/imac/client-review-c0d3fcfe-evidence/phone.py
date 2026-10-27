"""Isolated iPhone review helper. Native input; fresh screen and target every tap.
Web Inspector is geometry/setup evidence only; no DOM click/focus is used.
"""
import json,subprocess,pathlib,time,datetime,select,urllib.request,hashlib
E=pathlib.Path(__file__).resolve().parent
A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/client-review-c0d3fcfe-artifacts')
I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def run(*args):return json.loads(subprocess.check_output(args,text=True,timeout=55))
ALLOW_LIVE=False
_bridge=None
def read(s):
 global _bridge
 if _bridge is None:
  _bridge=subprocess.Popen(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/'inspector-stream.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
  __import__('atexit').register(_bridge.terminate)
 _bridge.stdin.write(json.dumps(s)+'\n');_bridge.stdin.flush()
 if not select.select([_bridge.stdout],[],[],20)[0]:
  _bridge.terminate();_bridge=None
  raise TimeoutError('Inspector transport stalled; no native action replayed')
 out=json.loads(_bridge.stdout.readline())
 if not out.get('ok'):raise Exception(out)
 return out['result']
def log(v):
 with (E/'native-events.jsonl').open('a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),**v})+'\n')
def shot(name):return run(I,'screenshot',str(E/(name+'.png')))
def inspect():return read("return {origin:location.origin,path:location.pathname+location.search,outer:scrollY,buttons:[...document.querySelectorAll('button,input,textarea,[role=tab]')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')).map(e=>({label:e.getAttribute('aria-label'),text:e.textContent?.trim().slice(0,90),placeholder:e.placeholder,section:e.dataset.section,command:e.dataset.commandId,rect:e.getBoundingClientRect().toJSON()}))};")
def tap(expression, perform=True):
 for attempt in range(18):
  screen=A/'private'/('pre-tap-'+str(time.time_ns())+'.png')
  run(I,'screenshot',str(screen))
  log({'privateFreshScreen':str(screen),'sha256':hashlib.sha256(screen.read_bytes()).hexdigest()})
  target=read("const e="+expression+";if(!e)return {ok:false,missing:true};const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;const s=p?.getBoundingClientRect();const top=Math.max(80,s?.top||0);const visible=Math.min(visualViewport.height,innerHeight-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0));let bottom=Math.min(visible-24,s?.bottom||visible);while(p&&bottom>top+80&&!p.contains(document.elementFromPoint(innerWidth*.65,bottom-20)))bottom-=20;const direct=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(direct&&(e===direct||e.contains(direct))&&r.y+r.height/2<visible-24)bottom=visible-24;let x=r.x+r.width/2,y=r.y+r.height/2;const ymin=Math.max(r.top+8,top+16),ymax=Math.min(r.bottom-8,bottom-16);if(ymin<=ymax)y=Math.max(ymin,Math.min(y,ymax));const t=document.elementFromPoint(x,y);return {ok:!!t&&(e===t||e.contains(t))&&!e.disabled&&!e.closest('[inert]')&&x>0&&x<innerWidth&&y>44&&y<bottom,missing:!r.width||!r.height,x,y,top,bottom,width:innerWidth,scroller:p?.className,scrollTop:p?.scrollTop,disabled:!!e.disabled,text:e.textContent?.trim().slice(0,70),label:e.getAttribute('aria-label'),origin:location.origin,path:location.pathname,rect:r.toJSON()};")
  log({'locate':expression,'target':target})
  if target.get('origin')!='capacitor://b6-reader-fixture.local' and not (ALLOW_LIVE and target.get('origin')=='capacitor://app.rorasocial.com'):raise Exception('fixture required')
  if not target.get('scroller') and target.get('y',100)<44:raise Exception('Fixture header is under status bar; no gesture')
  if target.get('missing') or target.get('disabled'):raise Exception('Missing/disabled target '+str(target))
  if run(I,'app-state').get('state')!=4:raise Exception('Rora no longer foreground')
  active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10)).get('value',{}).get('bundleId')
  log({'nativeActiveAppBeforeInput':active})
  if active!='com.rorasocial.app':raise Exception('Visible native app is not Rora; no input sent')
  if target['ok']:

   if perform:log({'nativeTap':run(I,'tap',str(target['x']),str(target['y']))});time.sleep(.22)
   return target
  if target['bottom']-target['top']<80:raise Exception('No safe scroll region '+str(target))
  down=target['y']>(target['top']+target['bottom'])/2;x=target['width']*.65;lo=target['bottom']-80;hi=max(target['top']+20,lo-(400 if abs(target['y']-(target['top']+target['bottom'])/2)>600 else 100))
  log({'nativeSwipe':run(I,'swipe',str(x),str(lo if down else hi),str(x),str(hi if down else lo),'--ms','300')});time.sleep(.18)
 raise Exception('Target not reached')
def label(s):return '[...document.querySelectorAll("button")].find(e=>e.getAttribute("aria-label")==='+json.dumps(s)+'&&e.getBoundingClientRect().height&&!e.closest("[inert]"))'
def text(s):return '[...document.querySelectorAll("button,[role=tab]")].find(e=>e.textContent.trim()==='+json.dumps(s)+'&&e.getBoundingClientRect().height&&!e.closest("[inert]"))'
def selector(s):return 'document.querySelector('+json.dumps(s)+'&&e.getBoundingClientRect().height&&!e.closest("[inert]"))'
_scale_value=None
def scale(value):
 global _scale_value
 assert value in [100,130,200]
 if _scale_value==value:return
 result=read("if(!(window.__B6_DEVICE_FIXTURE__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__))throw Error('fixture only');const next="+json.dumps(str(value)+'%' if value!=100 else '')+";const changed=document.documentElement.style.webkitTextSizeAdjust!==next;if(changed){document.documentElement.style.webkitTextSizeAdjust=next;window.dispatchEvent(new Event('rora:text-scale'));}return {changed,value:getComputedStyle(document.documentElement).webkitTextSizeAdjust,zoom:visualViewport.scale};")
 log({'isolatedTextScaleNotOS':result});_scale_value=value
 if result['changed']:time.sleep(.6)
def dismiss():
 try:
  log({'nativeKeyboardDone':run(I,'dismiss-keyboard')});time.sleep(.3)
 except subprocess.CalledProcessError as error:
  # Never replay Done after a failed acknowledgement. Inspect its actual end state.
  path=A/'private'/('dismiss-ack-'+str(time.time_ns())+'.png');run(I,'screenshot',str(path))
  active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10)).get('value',{}).get('bundleId')
  actual=read('return {origin:location.origin,route:location.pathname+location.search,outer:scrollY,cover:Math.max(innerHeight-visualViewport.height,Number(window.__roraKeyboardCover)||0),activeTag:document.activeElement?.tagName};')
  log({'nativeDismissAcknowledgementError':str(error.output),'freshNativeScreen':str(path),'activeApp':active,'actual':actual,'noNativeRetry':True})
  if active!='com.rorasocial.app' or run(I,'app-state').get('state')!=4 or actual['origin']!='capacitor://b6-reader-fixture.local' or actual['cover']!=0 or actual['activeTag'] in ['INPUT','TEXTAREA']:raise
def type_text(s):
 if read("return !!(window.__B6_DEVICE_FIXTURE__||window.__CP04_FIXTURE__||window.__CP05_FIXTURE__||window.__CP0607_FIXTURE__);")!=True:raise Exception('fixture only')
 log({'nativeType':run(I,'type',s)});time.sleep(.15)
def capture(name):
 shot(name);v=read((E/'geometry.js').read_text());(E/(name+'.json')).write_text(json.dumps(v,indent=2));log({'capture':name,'outer':v['outer'],'viewport':v['viewport'],'active':v['active']});print(json.dumps({'capture':name,'outer':v['outer'],'viewport':v['viewport'],'active':v['active']}),flush=True);return v
def enter(name):
 scale(100)
 expr="(()=>{let e=document.querySelector("+json.dumps('button[aria-label="Open details for '+name+'"]')+");while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()"
 tap(expr,False);origin=read("return {path:location.pathname,scroll:document.querySelector('.main-verses-mobile-stage')?.scrollTop};")
 tap(expr);time.sleep(.4);return origin

def menu():
 tap(label('Open Verse menu'))
 if read("return !![...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes');"):tap(text('Advance fixture time 28 minutes'))
def command(s,id):
 tap(selector('[data-role="command-panel-input"]'));type_text(s);dismiss();tap(selector('[data-command-id="'+id+'"]'));time.sleep(.5)
def exit_verse():
 scale(100);tap(selector('.rd-chrome .rd-phone-exit'));time.sleep(.3)

def reset_bridge():
 global _bridge
 if _bridge is not None:_bridge.terminate();_bridge=None

def brief():
 v=inspect();v['buttons']=[x for x in v['buttons'] if x['rect']['y']<850 and x['rect']['bottom']>50];print(json.dumps(v),flush=True);return v

def swipe_area(expression, direction, edge=False):
 # Each native gesture starts from a fresh screenshot and current hit-tested surface.
 shot('gesture-current')
 target=read('const e='+expression+';if(!e)throw Error("missing gesture surface");const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,origin:location.origin,tag:e.tagName};')
 assert target['origin']=='capacitor://b6-reader-fixture.local' or (ALLOW_LIVE and target['origin']=='capacitor://app.rorasocial.com')
 assert run(I,'app-state').get('state')==4
 x=target['x'];y=target['y'];w=target['w'];h=target['h'];cy=max(160,min(680,y+h*.5))
 if direction=='right':pts=(3 if edge else x+w*.2,cy,x+w*.82,cy)
 elif direction=='left':pts=(x+w*.82,cy,x+w*.2,cy)
 elif direction=='up':pts=(x+w*.65,min(740,y+h*.85),x+w*.65,max(150,y+h*.2))
 elif direction=='down':pts=(x+w*.65,max(150,y+h*.2),x+w*.65,min(740,y+h*.85))
 else:raise ValueError(direction)
 log({'gestureSurface':target,'direction':direction,'edge':edge,'nativeSwipe':run(I,'swipe',*[str(n)for n in pts],'--ms','380')});time.sleep(.5)

def panel_exit():
 menu()
 exit_expr="[...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Exit Verse'&&e.getBoundingClientRect().height)"
 tap(exit_expr);time.sleep(.4)

def drag_handle(direction):
 expression="[...document.querySelectorAll('button')].find(e=>['Expand discussion','Collapse discussion'].includes(e.getAttribute('aria-label'))&&e.getBoundingClientRect().height)"
 p=tap(expression,False)
 end=max(100,p['y']-300) if direction=='up' else min(850,p['y']+400)
 log({'nativeSheetDrag':run(I,'swipe',str(p['x']),str(p['y']),str(p['x']),str(end),'--ms','600')});time.sleep(.6)

def search_enter(name, query=None):
 if read('return location.pathname;').startswith('/verse/'):panel_exit()
 tap(label('Open Search your joined verses'))
 tap(selector('input[aria-label="Search your joined verses"]'));type_text(query or name);dismiss()
 tap(label('Open '+name));time.sleep(.4)

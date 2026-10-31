"""Ordinary iPhone flow audit helper. Native input; fresh screen and target every tap.
Web Inspector is geometry/setup evidence only; no DOM click/focus is used.
"""
import json,subprocess,pathlib,time,datetime,select,urllib.request,hashlib
E=pathlib.Path(__file__).resolve().parent
A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-release1-attempt3')
I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def run(*args):return json.loads(subprocess.check_output(args,text=True,timeout=55))
ALLOW_LIVE=True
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
 with (A/'private/native-events.jsonl').open('a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),**v})+'\n')
def shot(name):return run(I,'screenshot',str(E/(name+'.png')))
def inspect():return read("return {origin:location.origin,path:location.pathname+location.search,outer:scrollY,buttons:[...document.querySelectorAll('button,input,textarea,[role=tab]')].filter(e=>{const r=e.getBoundingClientRect();return r.height&&r.right>0&&r.left<innerWidth&&r.bottom>44&&r.top<innerHeight&&!e.closest('[inert]')}).map(e=>({label:e.getAttribute('aria-label'),text:e.textContent?.trim().slice(0,90),placeholder:e.placeholder,section:e.dataset.section,command:e.dataset.commandId,rect:e.getBoundingClientRect().toJSON()}))};")
def tap(expression, perform=True):
 for attempt in range(3):
  screen=A/'private'/('pre-tap-'+str(time.time_ns())+'.png')
  run(I,'screenshot',str(screen))
  log({'privateFreshScreen':str(screen),'sha256':hashlib.sha256(screen.read_bytes()).hexdigest()})
  target=read("const e="+expression+";if(!e)return {ok:false,missing:true};const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;const s=p?.getBoundingClientRect();const top=Math.max(80,s?.top||0);const visible=Math.min(visualViewport.height,innerHeight-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rora-keyboard-cover'))||0));let bottom=Math.min(visible-24,s?.bottom||visible);while(p&&bottom>top+80&&!p.contains(document.elementFromPoint(innerWidth*.65,bottom-20)))bottom-=20;const direct=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(direct&&(e===direct||e.contains(direct))&&r.y+r.height/2<visible-24)bottom=visible-24;let x=r.x+r.width/2,y=r.y+r.height/2;const ymin=Math.max(r.top+8,top+16),ymax=Math.min(r.bottom-8,bottom-16);if(ymin<=ymax)y=Math.max(ymin,Math.min(y,ymax));const t=document.elementFromPoint(x,y);return {ok:!!t&&(e===t||e.contains(t))&&!e.disabled&&!e.closest('[inert]')&&x>0&&x<innerWidth&&y>44&&y<bottom,missing:!r.width||!r.height,x,y,top,bottom,width:innerWidth,scroller:p?.className,scrollTop:p?.scrollTop,disabled:!!e.disabled,text:e.textContent?.trim().slice(0,70),label:e.getAttribute('aria-label'),origin:location.origin,path:location.pathname,rect:r.toJSON()};")
  log({'locate':expression,'target':target})
  if target.get('missing') and 'origin' not in target:
   time.sleep(.4);continue
  if target.get('origin')!='capacitor://app.rorasocial.com':raise Exception('ordinary Rora required')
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
def selector(s):return 'document.querySelector('+json.dumps(s)+')'

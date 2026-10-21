# Isolated fixture only, native input. Every tap has a fresh screenshot, DOM
# target and hit-test. No save, publish, share or social controls are allowed.
from pathlib import Path
import json,subprocess,sys,time,datetime
E=Path(__file__).resolve().parent;I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi'
def call(*a):
 r=subprocess.run(a,text=True,capture_output=True,timeout=60)
 if r.returncode:
  log({'action':'native-tool-failure-no-retry','command':list(a),'status':r.returncode,'output':r.stdout,'stderr':r.stderr});raise RuntimeError('Native tool failed; inspect before further input')
 return json.loads(r.stdout)
def read(js):
 for attempt in range(2):
  r=subprocess.run([W,js],text=True,capture_output=True,timeout=60)
  if r.returncode==0:return json.loads(r.stdout)
  log({'action':'read-only-inspector-failure','status':r.returncode,'output':r.stdout[:500],'stderr':r.stderr[:500]})
 raise RuntimeError('Inspector read failed; no input retry')
def log(v):
 with (E/'walk-events.jsonl').open('a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),**v})+'\n')
def shot(n):return call(I,'screenshot',str(E/(n+'.png')))
def locate(expr):
 return read('''if(!window.__B6_DEVICE_FIXTURE__)throw new Error('fixture required');const e=EXPR;if(!e) return null;const r=e.getBoundingClientRect();let p=e.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+2&&/auto|scroll/.test(getComputedStyle(p).overflowY)))p=p.parentElement;const s=p?.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return {path:location.pathname,label:e.getAttribute('aria-label'),text:e.textContent?.trim().slice(0,100),r:r.toJSON(),x,y,hit:!!t&&(t===e||e.contains(t)),disabled:!!e.disabled,top:Math.max(48,s?.top||48),bottom:Math.min(visualViewport.height-34,s?.bottom||visualViewport.height-34),scroll:!!p,width:innerWidth};'''.replace('EXPR',expr))
def tap(n,expr):
 for attempt in range(10):
  shot(n+'-before')
  d=locate(expr);log({'action':'fresh-target','name':n,'target':d})
  if not d:raise RuntimeError('No target '+n)
  if d['disabled']:raise RuntimeError('Disabled '+n)
  # The expression is an explicit safe-navigation allowlist supplied below.
  if d['hit'] and 48<d['y']<d['bottom'] and (not d['scroll'] or d['top']+4<d['y']):
   assert call(I,'app-state')['state']==4
   log({'action':'native-tap','name':n,'result':call(I,'tap',str(d['x']),str(d['y']))});time.sleep(.35);return
  if not d['scroll']:raise RuntimeError('Occluded '+n)
  lo=d['bottom']-(140 if d['path'].startswith('/main/') else 30);hi=d['top']+30;x=d['width']*.6;down=d['y']>d['bottom']
  log({'action':'native-reveal','name':n,'result':call(I,'swipe',str(x),str(lo if down else hi),str(x),str(hi if down else lo),'--ms','350')});time.sleep(.3)
 raise RuntimeError('Unreachable '+n)
def state_swipe(n,d):
 shot(n+'-before');r=d['rect'];x=(r['left']+r['right'])/2;lo=min(r['bottom'],d['vv']-34)-45;hi=max(r['top'],48)+45
 try:
  result=call(I,'swipe',str(x),str(lo),str(x),str(hi),'--ms','350')
  log({'action':'native-state-scroll','name':n,'freshSurface':d,'result':result})
 except RuntimeError:
  shot(n+'-response-error');assert call(I,'app-state')['state']==4
  after=read("const e=document.querySelector('[data-b6-state-samples]');return {top:e?.scrollTop,fixture:!!window.__B6_DEVICE_FIXTURE__};")
  log({'action':'inspect-after-swipe-error-no-repeat','before':d,'after':after})
  if not after['fixture'] or after['top']<=d['top']+2:raise
 time.sleep(.3)
def label(s):return 'document.querySelector('+json.dumps('button[aria-label='+json.dumps(s)+']')+')'
def section(s):return 'document.querySelector('+json.dumps('button[data-section="'+s+'"]')+')'
def scale(n):
 log({'action':'isolated-scale-not-OS','value':n,'result':read("if(!window.__B6_DEVICE_FIXTURE__)throw new Error('fixture required');document.documentElement.style.webkitTextSizeAdjust="+json.dumps('200%' if n==200 else '')+";window.dispatchEvent(new Event('rora:text-scale'));return {adjust:document.documentElement.style.webkitTextSizeAdjust,zoom:visualViewport.scale};")});time.sleep(.35)
def capture(n):
 import importlib.util
 spec=importlib.util.spec_from_file_location('colors_offline',E/'colors-offline.py');module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
 d=read((E/'collect-colors.js').read_text());d['contrast']=module.measure(d);d['geometryScope']='Previous containment pass carried; this collector checks colors'
 (E/(n+'.json')).write_text(json.dumps(d,indent=2)+'\n');shot(n)
 print(json.dumps({'name':n,'roles':len(d['contrast']['rows']),'contrastFailures':len(d['contrast']['failures']),'minRatio':min(r['ratio'] for r in d['contrast']['rows']),'outerY':d['outerY']}),flush=True)
def swipe(n):
 shot(n+'-before');d=read("return {path:location.pathname,viewport:visualViewport.height,width:innerWidth,root:document.querySelector('.v-command-panel-content')?.getBoundingClientRect().toJSON()};");log({'action':'fresh-scroll-surface','name':n,'screen':d});r=d['root'];assert r
 log({'action':'native-swipe','name':n,'result':call(I,'swipe',str(d['width']*.6),str(min(r['bottom'],d['viewport']-34)-40),str(d['width']*.6),str(max(r['top'],48)+30),'--ms','350')});time.sleep(.3)
if __name__=='__main__':
 palette=sys.argv[1];name='Night Margins' if palette=='night' else 'Daylight Letters';scale(100)
 entry='''(()=>{let e=LABEL;while(e){const b=[...e.querySelectorAll('button')].filter(x=>x.innerText==='Enter');if(b.length===1)return b[0];e=e.parentElement;}return null;})()'''.replace('LABEL',label('Open details for '+name))
 tap(palette+'-enter',entry);time.sleep(.6)
 clock="[...document.querySelectorAll('button')].find(e=>e.innerText==='Advance fixture time 28 minutes')"
 if read('return !!('+clock+');'):tap(palette+'-clock',clock)
 tap(palette+'-menu',label('Open Verse menu'))
 for size in [100,200]:
  scale(size)
  for page in ['recipe','insights','resources','moderation']:
   n=f'iphone-{palette}-{size}-{page}';tap(n+'-enter',section(page));capture(n)
   if page=='resources':swipe(n+'-cards');capture(n+'-cards')
   tap(n+'-back',label('Back to Verse menu'))
 # Preserve the unaffected editor keyboard path while checking scoped form sizing.
 tap(palette+'-editor-section',section('recipe'))
 tap(palette+'-edit-identity',"[...document.querySelectorAll('button')].find(e=>e.innerText.startsWith('Edit archive identity'))")
 capture('iphone-'+palette+'-200-editor')
 log({'action':'native-dismiss','result':call(I,'dismiss-keyboard')});time.sleep(.3)
 tap(palette+'-close-editor',label('Close Edit archive identity'))
 scale(100)
 tap(palette+'-exit',label('Exit Verse to Rora'))
 print('SWEEP-COMPLETE '+palette,flush=True)

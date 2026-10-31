"""Read-only native navigation: fresh screen, foreground and hit test every tap.
No text input or social/account mutation controls are permitted here.
"""
import subprocess,select,json,pathlib,sys,time,urllib.request,hashlib,datetime
E=pathlib.Path(__file__).resolve().parent
P=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-flows/private')
I='/Users/josh/.local/share/rora-ios-device/bin/iphone'
mode=sys.argv[1]; name=sys.argv[2]
proc=subprocess.Popen(['/Users/josh/.cache/rora-ios-tooling/venv/bin/python',str(E/'inspector-stream.py')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
def read(js):
 proc.stdin.write(json.dumps(js)+'\n');proc.stdin.flush()
 if not select.select([proc.stdout],[],[],25)[0]:raise TimeoutError('Inspector timeout')
 v=json.loads(proc.stdout.readline());assert v.get('ok'),v;return v['result']
try:
 shot=P/(name+'.png');subprocess.run([I,'screenshot',str(shot)],capture_output=True,check=True)
 assert json.loads(subprocess.check_output([I,'app-state'],text=True))['state']==4
 assert json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo'))['value']['bundleId']=='com.rorasocial.app'
 v=read("return {origin:location.origin,path:location.pathname,focus:document.activeElement?.tagName,dialogs:document.querySelectorAll('[role=dialog]').length,outer:scrollY,viewport:{width:innerWidth,height:innerHeight,vv:visualViewport.height},controls:[...document.querySelectorAll('button,a,input,[role=tab]')].filter(e=>{const r=e.getBoundingClientRect();return r.height&&r.right>0&&r.left<innerWidth&&r.bottom>44&&r.top<850&&!e.closest('[inert]')}).map(e=>({tag:e.tagName,label:e.getAttribute('aria-label'),text:e.tagName==='INPUT'?null:e.textContent.trim().slice(0,75),type:e.type,rect:e.getBoundingClientRect().toJSON()}))};")
 assert v['origin']=='capacitor://app.rorasocial.com'
 event={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'method':'native capture; DOM read-only localization','screenshot':str(shot),'sha256':hashlib.sha256(shot.read_bytes()).hexdigest(),'view':v}
 if mode=='tap':
  label=sys.argv[3]
  assert label in ['Back to settings','Back to Main','Support','Open menu','Feed','Settings','Back','Close','Open profile menu','Open settings','Account','Security','Privacy','Help','Legal','About','Notifications','Close settings','Account Lifecycle','Sessions & Password','Delete account','Change password','Cancel']
  expr="[...document.querySelectorAll('button,a,[role=tab]')].filter(e=>e.getBoundingClientRect().height&&!e.closest('[inert]')).find(e=>(e.getAttribute('aria-label')||e.textContent.trim())==="+json.dumps(label)+")"
  t=read("const e="+expr+";if(!e)return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,h=document.elementFromPoint(x,y);return {x,y,ok:!!h&&(h===e||e.contains(h))&&!e.disabled&&y>44&&y<innerHeight-24};")
  assert t and t['ok'],t
  event['target']=label;event['nativeInput']=json.loads(subprocess.check_output([I,'tap',str(t['x']),str(t['y'])],text=True))
 else:assert mode=='inspect'
 (P/(name+'-raw.json')).write_text(json.dumps(event,indent=2)+'\n')
 allowed={'Back to settings','Back to Main','Support','Open menu','Feed','Settings','Back','Close','Account','Security','Privacy','Help','Legal','About','Notifications','Close settings','Edit profile','General','Contact','Delete account','Log out','Account Lifecycle','Sessions & Password','Change password','Cancel','Schedule deletion','Update password'}
 sanitized={**event,'view':{**v,'controls':[x for x in v['controls'] if (x['label'] or x['text']) in allowed]}}
 (E/(name+'.json')).write_text(json.dumps(sanitized,indent=2)+'\n')
 print(json.dumps({k:event[k] for k in ['at','target','nativeInput']} if mode=='tap' else v))
finally:proc.terminate()

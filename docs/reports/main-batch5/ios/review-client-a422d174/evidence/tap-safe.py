"""One native tap: recapture screen/tree and freshly resolve a specified safe target.
Requires exclusive `iphone hold`. Never accepts social/action controls.
"""
import sys,json,subprocess,re
from pathlib import Path
selector,expected,stem=sys.argv[1:4]
record=len(sys.argv)>4 and sys.argv[4]=="record"
I='/Users/josh/.local/share/rora-ios-device/bin/iphone';W='/Users/josh/.cache/rora-ios-tooling/wi';p=Path('.b5-builds/client-a422d174-evidence')
def run(args):return json.loads(subprocess.check_output(args,text=True))
assert not re.search(r'\b(call|video|send|join|request|follow|like|unlike|favourite|favorite|report|block|delete)\b',expected,re.I),expected
assert expected in ['Feed','Fixture uncertain','Fixture offline','Fixture service','Hide fixtures','Close','Diagnostic empty field'], expected
state=run([I,'app-state']);assert state['state']==4,state
run([I,'screenshot',str(p/(stem+'-before.png'))]);run([I,'source','--out',str(p/(stem+'-tree.json'))])
js='''const selector=SELECTOR, expected=EXPECTED;const first=selector.endsWith('::first');const matches=[...document.querySelectorAll(first?selector.slice(0,-7):selector)].filter(e=>(e.getAttribute('aria-label')||e.getAttribute('placeholder')||e.innerText||'').trim()===expected);const candidates=first?matches.slice(0,1):matches;if(candidates.length!==1)throw Error('Expected unique target '+candidates.length);const e=candidates[0],r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {at:new Date().toISOString(),path:location.pathname,x,y,label:expected,tag:e.tagName,role:e.getAttribute('role'),disabled:!!e.disabled||e.getAttribute('aria-disabled')==='true',inert:!!e.closest('[inert]'),blank:e.value===undefined||e.value.length===0,hit:e.contains(document.elementFromPoint(x,y)),rect:r.toJSON(),viewport:{width:innerWidth,height:innerHeight},dialogs:document.querySelectorAll('[role=dialog]').length};'''.replace('SELECTOR',json.dumps(selector)).replace('EXPECTED',json.dumps(expected))
t=run([W,js]);(p/(stem+'-target.json')).write_text(json.dumps(t,indent=2)+'\n')
assert t['hit'] and not t['disabled'] and not t['inert'] and t['blank'],t
# Alarm is absent in the freshly reviewed cards screen; keep status/call header targets out of scope.
assert 0<t['x']<t['viewport']['width'] and 96<t['y']<t['viewport']['height']-12,t
capture=None
if record:
 capture=subprocess.Popen([I,'record',str(p/(stem+'-frames')),'--seconds','4'],stdout=open(p/(stem+'-record.json'),'w'))
result=run([I,'tap',str(t['x']),str(t['y'])]);(p/(stem+'-touch.json')).write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'target':t,'native':result}))

if capture: assert capture.wait()==0

"""Run inside iphone hold. Fresh target + hit test before every native tap.
No product injection or typing; screenshots and geometry are evidence only.
"""
import json, subprocess, sys, pathlib, datetime
E=pathlib.Path(__file__).resolve().parent
I='/Users/josh/.local/share/rora-ios-device/bin/iphone'
W='/Users/josh/.cache/rora-ios-tooling/wi'
def run(*args):
    out=subprocess.check_output(args,text=True)
    return json.loads(out)
def capture(label):
    value=run(I,'screenshot',str(E/(label+'.png')))
    (E/(label+'-capture.json')).write_text(json.dumps(value,indent=2))
    value=run(W,(E/'geometry.js').read_text())
    (E/(label+'-geometry.json')).write_text(json.dumps(value,indent=2))
    print(json.dumps({"path":value["path"],"outer":value["outer"],"viewport":value["viewport"],"controls":[{"label":x["label"],"text":x["text"],"bottom":x["rect"]["bottom"]} for x in value["controls"] if not x["inert"]]}))
def log(value):
    with (E/'phone-events.jsonl').open('a') as f: f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),**value})+'\n')
cmd,label=sys.argv[1:3]
if cmd=='capture': capture(label)
elif cmd=='tap':
    selector=sys.argv[3]
    # Exact selectors chosen by reviewer from the current rendered state.
    query='''const all=[...document.querySelectorAll(SELECTOR)].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.closest('[inert]')}); if(all.length!==1)return {ok:false,count:all.length}; const e=all[0],r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return {ok:!e.disabled&&x>0&&x<innerWidth&&y>0&&y<(visualViewport?.height||innerHeight)&&(e===t||e.contains(t)),x,y,tag:e.tagName,label:e.getAttribute('aria-label'),text:e.textContent?.trim().slice(0,100),path:location.pathname};'''.replace('SELECTOR',json.dumps(selector))
    run(I,'screenshot',str(E/(label+'-before.png')))
    target=run(W,query); log({'action':'locate','selector':selector,'target':target})
    if not target['ok']: raise SystemExit('Refused absent, occluded or offscreen target '+json.dumps(target))
    if any(word in (target.get('label') or '').lower() for word in ['send','publish','delete','share','like','join','report','follow','save changes']): raise SystemExit('Refused consequential control')
    state=run(I,'app-state'); log({'action':'foreground-before-tap','state':state})
    if state.get('state')!=4: raise SystemExit('Refused tap: Rora is not foreground')
    log({'action':'native-tap','target':target,'result':run(I,'tap',str(target['x']),str(target['y']))})
elif cmd=='swipe':
    run(I,'screenshot',str(E/(label+'-before.png')))
    log({'action':'native-swipe','coordinates':sys.argv[3:],'result':run(I,'swipe',*sys.argv[3:],'--ms','350')})
elif cmd=='dismiss':
    log({'action':'native-dismiss','result':run(I,'dismiss-keyboard')})
elif cmd=='scale':
    assert label in ['100','200']
    # Isolated physical-render check using exactly RoraTextSize.script's web
    # effect. This does not claim an OS Settings/Dynamic Type gesture.
    value='' if label=='100' else '200%'
    result=run(W,"if(!window.__B6_DEVICE_FIXTURE__)throw new Error('fixture only');document.documentElement.style.webkitTextSizeAdjust="+json.dumps(value)+";window.dispatchEvent(new Event('rora:text-scale'));return {scale:document.documentElement.style.webkitTextSizeAdjust};")
    log({'action':'isolated-text-scale-not-OS-gesture','result':result})
else: raise SystemExit('unknown action')

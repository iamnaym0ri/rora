from phone import *
import phone
phone.ALLOW_LIVE=True
def capture_public(name):
 shot(name)
 d=read((E/'geometry.js').read_text())
 public={k:d[k] for k in ['at','method','origin','outer','viewport','active']}
 public['controls']=[{'label':x['label'],'text':x['text'],'disabled':x['disabled'],'rect':x['rect']} for x in d['controls'] if x['label'] in ['Back to Command Panel','Close Command Panel','Exit Verse'] or x['text']=='Exit Verse']
 public['panel']=read('const e=document.querySelector(".v-command-panel");const b=document.querySelector(".v-command-panel-body");return {panel:e?.getBoundingClientRect().toJSON(),body:b?.getBoundingClientRect().toJSON(),scrollTop:b?.scrollTop,scrollHeight:b?.scrollHeight,clientHeight:b?.clientHeight,hasIndex:!!document.querySelector("[data-section=resources]")};')
 public['screenshotSha256']=hashlib.sha256((E/(name+'.png')).read_bytes()).hexdigest()
 (E/(name+'.json')).write_text(json.dumps(public,indent=2));print(json.dumps(public),flush=True);return public

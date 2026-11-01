from phone import *
import sys
mode=sys.argv[1]
def save(n,d):
 (E/(n+'.json')).write_text(json.dumps(d,indent=2)+'\n');return d
if mode=='inspect':
 d=inspect();d['buttons']=[v for v in d['buttons'] if 0<=v['rect']['x']<414 and 0<=v['rect']['y']<896];print(json.dumps(d))
elif mode=='label':tap(label(sys.argv[2]));print(json.dumps({'path':read('return location.pathname;')}))
elif mode=='text':tap(text(sys.argv[2]));print(json.dumps({'path':read('return location.pathname;')}))
elif mode=='selector':tap(selector(sys.argv[2]));print(json.dumps({'path':read('return location.pathname;')}))
elif mode=='keyboard':
 assert read("return document.querySelector('[role=dialog] h3')?.textContent;")=='Schedule account deletion?'
 tap(selector('[role=dialog] textarea'))
 assert read("return document.activeElement?.tagName;")=='TEXTAREA'
 d=save('settings-keyboard',read((E/'modal-probe.js').read_text()));shot('settings-keyboard');print(json.dumps(d))
else:raise Exception('Unknown stage')

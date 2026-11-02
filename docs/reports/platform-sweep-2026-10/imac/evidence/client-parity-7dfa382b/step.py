from phone import *
import sys
mode=sys.argv[1]
if mode=='inspect':
 d=inspect();d['buttons']=[v for v in d['buttons'] if 0<=v['rect']['x']<414 and 0<=v['rect']['y']<896];print(json.dumps(d))
elif mode=='label':tap(label(sys.argv[2]));print(json.dumps({'path':read('return location.pathname;')}))
elif mode=='text':tap(text(sys.argv[2]));print(json.dumps({'path':read('return location.pathname;')}))
elif mode=='selector':tap(selector(sys.argv[2]));print(json.dumps({'path':read('return location.pathname;')}))
elif mode=='link':tap('[...document.querySelectorAll("a")].find(e=>e.textContent.trim()==='+json.dumps(sys.argv[2])+')');print(json.dumps({'path':read('return location.pathname+location.search;')}))
else:raise Exception('Unrecognized action')

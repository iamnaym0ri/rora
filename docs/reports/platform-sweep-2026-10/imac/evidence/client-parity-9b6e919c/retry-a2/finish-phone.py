from phone import *
run(I,'screenshot',str(A/'private/dm-final-before-back.png'))
p=A/'private/dm-native-labels.json';run(I,'source','--out',str(p))
def walk(x):
 if isinstance(x,dict):
  yield x
  for v in x.values():yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
labels={'Attach image or file','Message','Send message','Back to conversations','Message actions'}
d=[{k:x.get(k) for k in ['type','label','enabled','rect']} for x in walk(json.loads(p.read_text())) if x.get('label') in labels]
(E/'dm-native-labels.json').write_text(json.dumps(d,indent=2)+'\n')
tap(label('Back to conversations'));time.sleep(.8);tap(label('Feed'));time.sleep(.8)
print(json.dumps({'path':read('return location.pathname;'),'nativeLabels':list({x['label'] for x in d})}))

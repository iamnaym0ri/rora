from phone import *
def walk(x):
 if isinstance(x,dict):
  yield x
  for v in x.values():yield from walk(v)
 elif isinstance(x,list):
  for v in x:yield from walk(v)
def capture(name):
 shot(name);run(I,'source','--out',str(E/(name+'.json')));return list(walk(json.loads((E/(name+'.json')).read_text())))
run(I,'activate','com.apple.Preferences');nodes=capture('voiceover-restore-before')
assert any(v.get('label')=='VoiceOver' for v in nodes)
# The first cell directly under the VoiceOver heading is the switch row.
rows=[v for v in nodes if v.get('type')=='Cell' and 110<v.get('rect',{}).get('y',999)<175];assert len(rows)==1
r=rows[0]['rect'];run(I,'tap',str(r['x']+r['width']-50),str(r['y']+r['height']/2))
nodes=capture('voiceover-restore-focused');rows=[v for v in nodes if v.get('type')=='Cell' and 110<v.get('rect',{}).get('y',999)<175];assert len(rows)==1
r=rows[0]['rect'];sid=pathlib.Path('/Users/josh/.local/state/rora-ios-device/session').read_text().strip()
request=urllib.request.Request('http://127.0.0.1:8100/session/'+sid+'/wda/doubleTap',data=json.dumps({'x':r['x']+r['width']-50,'y':r['y']+r['height']/2}).encode(),headers={'Content-Type':'application/json'},method='POST')
log({'voiceoverRestore':json.load(urllib.request.urlopen(request,timeout=20))})
nodes=capture('voiceover-restored');values=[v.get('value') for v in nodes if v.get('type')=='Switch' and v.get('label')=='VoiceOver'];assert values==['0'];(E/'voiceover-restored-state.json').write_text(json.dumps({'VoiceOver':'off','values':values},indent=2)+'\n');run(I,'activate');print('VoiceOver restored OFF')

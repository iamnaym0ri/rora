from phone import *
run(I,'screenshot',str(E/'voiceover-confirm-before.png'))
nodes=run(I,'find','--label','Use VoiceOver')['elements'];assert len(nodes)==1
r=nodes[0]['rect'];run(I,'tap',str(r['x']+r['width']/2),str(r['y']+r['height']/2))
run(I,'screenshot',str(E/'voiceover-confirm-focused.png'))
nodes=run(I,'find','--label','Use VoiceOver')['elements'];assert len(nodes)==1
r=nodes[0]['rect'];sid=pathlib.Path('/Users/josh/.local/state/rora-ios-device/session').read_text().strip()
request=urllib.request.Request('http://127.0.0.1:8100/session/'+sid+'/wda/doubleTap',data=json.dumps({'x':r['x']+r['width']/2,'y':r['y']+r['height']/2}).encode(),headers={'Content-Type':'application/json'},method='POST')
out=json.load(urllib.request.urlopen(request,timeout=20));log({'voiceoverNativeConfirm':out})
run(I,'screenshot',str(E/'voiceover-confirm-after.png'));run(I,'source','--out',str(E/'voiceover-confirm-after.json'));print(json.dumps(out))

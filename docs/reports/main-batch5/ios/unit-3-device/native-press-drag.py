import json,pathlib,urllib.request,sys
sid=pathlib.Path.home().joinpath('.local/state/rora-ios-device/session').read_text().strip()
coords=list(map(float,sys.argv[1:5])) if len(sys.argv)>4 else [65,300,175,300]
data=dict(zip(['fromX','fromY','toX','toY'],coords),duration=0.4)
r=urllib.request.Request('http://127.0.0.1:8100/session/'+sid+'/wda/dragfromtoforduration',data=json.dumps(data).encode(),headers={'Content-Type':'application/json'},method='POST')
with urllib.request.urlopen(r,timeout=30) as response:
 print(json.dumps({'method':'native XCTest pressForDuration thenDragToCoordinate','input':data,'result':json.load(response)}))

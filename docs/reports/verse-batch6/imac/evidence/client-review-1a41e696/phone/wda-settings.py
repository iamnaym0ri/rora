from pathlib import Path
import urllib.request,json
E=Path(__file__).resolve().parent;sid=Path('/Users/josh/.local/state/rora-ios-device/session').read_text().strip();url='http://127.0.0.1:8100/session/'+sid+'/appium/settings'
def get():return json.load(urllib.request.urlopen(url,timeout=10))
before=get();req=urllib.request.Request(url,data=json.dumps({'settings':{'waitForIdleTimeout':0,'animationCoolOffTimeout':0,'activeAppDetectionPoint':'207,250'}}).encode(),headers={'Content-Type':'application/json'},method='POST');result=json.load(urllib.request.urlopen(req,timeout=10));after=get();(E/'wda-settings.json').write_text(json.dumps({'before':before,'result':result,'after':after,'scope':'Owned WDA session only. No Rora/device setting changed. Native screenshots and target/hit tests still precede every touch.'},indent=2));print('Owned WDA idle waits adjusted')

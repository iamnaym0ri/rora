from phone import *
def setup(query):
 read("if(location.origin!=='capacitor://b6-reader-fixture.local')throw Error('fixture only');setTimeout(()=>location.replace('/verse/71?'+"+json.dumps(query)+"),60);return true;");reset_bridge();time.sleep(.8)
def rows():return read('return {requests:window.__CP02_FIXTURE__.requests,blocked:window.__CP02_FIXTURE__.blocked,operations:window.__CP02_FIXTURE__.operationRows()};')
def saveproof(name):
 v=rows();(E/(name+'-requests.json')).write_text(json.dumps(v,indent=2));print(json.dumps({'proof':name,**v}),flush=True);return v

def native_option(name):
 path=A/'private'/('native-picker-'+str(time.time_ns())+'.png');run(I,'screenshot',str(path))
 active=json.load(urllib.request.urlopen('http://127.0.0.1:8100/wda/activeAppInfo',timeout=10)).get('value',{}).get('bundleId')
 assert active=='com.rorasocial.app' and run(I,'app-state')['state']==4
 found=run(I,'find','--label',name);log({'nativePickerFresh':found,'privateScreenshot':str(path)})
 log({'nativePickerTap':run(I,'tap-element','--label',name)});time.sleep(.3)

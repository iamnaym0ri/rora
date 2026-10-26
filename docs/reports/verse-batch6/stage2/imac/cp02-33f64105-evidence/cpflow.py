from phone import *
def setup(query):
 read("if(location.origin!=='capacitor://b6-reader-fixture.local')throw Error('fixture only');setTimeout(()=>location.replace('/verse/71?'+"+json.dumps(query)+"),60);return true;");reset_bridge();time.sleep(.8)
def rows():return read('return {requests:window.__CP02_FIXTURE__.requests,blocked:window.__CP02_FIXTURE__.blocked,operations:window.__CP02_FIXTURE__.operationRows()};')
def saveproof(name):
 v=rows();(E/(name+'-requests.json')).write_text(json.dumps(v,indent=2));print(json.dumps({'proof':name,**v}),flush=True);return v

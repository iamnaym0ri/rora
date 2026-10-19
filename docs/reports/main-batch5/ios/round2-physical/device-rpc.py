import os,json,urllib.request,sys,pathlib,base64
assert os.environ.get('IPHONE_LOCK_TOKEN'),'exclusive device hold required'
sid=pathlib.Path('/Users/josh/.local/state/rora-ios-device/session').read_text().strip()
def req(method,path,data=None):
 r=urllib.request.Request('http://127.0.0.1:8100'+path,data=None if data is None else json.dumps(data).encode(),method=method,headers={'Content-Type':'application/json'})
 with urllib.request.urlopen(r,timeout=30) as f:return json.load(f)
cmd=sys.argv[1]
if cmd=='url': print(json.dumps(req('POST','/session/'+sid+'/url',{'url':sys.argv[2]})))
elif cmd=='active': print(json.dumps(req('GET','/wda/activeAppInfo')))
elif cmd=='terminate-rora': print(json.dumps(req('POST','/session/'+sid+'/wda/apps/terminate',{'bundleId':'com.rorasocial.app'})))
elif cmd=='pasteboard-check':
 r=req('POST','/session/'+sid+'/wda/getPasteboard',{'contentType':'plaintext'})
 value=base64.b64decode(r['value']).decode()
 print(json.dumps({'matchesFixture':value=='https://rorasocial.com/s/profile/rora','characters':len(value)}))
elif cmd=='targets':
 r=req('GET','/source?format=json')['value'];r=json.loads(r) if isinstance(r,str) else r
 matches=[]
 def walk(n):
  if isinstance(n,dict):
   if any(s in str(n.get('label','')).lower() for s in ['discord','instagram','tiktok','close','cancel','more','done']): matches.append({k:n.get(k) for k in ['type','label','rect']})
   for x in n.values():walk(x)
  elif isinstance(n,list):
   for x in n:walk(x)
 walk(r);print(json.dumps(matches))

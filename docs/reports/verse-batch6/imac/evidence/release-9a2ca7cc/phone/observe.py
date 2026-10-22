from phone import *
import sys
name=sys.argv[1]
p=A/'private'/(name+'.png');run(I,'screenshot',str(p))
v=inspect();v.update({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'source':'9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc','method':'native WDA capture plus read-only Web Inspector; no DOM input','screenshotSha256':hashlib.sha256(p.read_bytes()).hexdigest(),'privateScreenshot':str(p),'state':run(I,'app-state')})
(A/'private'/(name+'.json')).write_text(json.dumps(v,indent=2))
print(json.dumps(v),flush=True)

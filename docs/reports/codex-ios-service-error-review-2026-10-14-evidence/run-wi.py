import datetime,json,os,subprocess,sys
from pathlib import Path
root=Path(__file__).parent
name=sys.argv[1]
start=datetime.datetime.now(datetime.timezone.utc).isoformat()
env=dict(os.environ,WI_WAIT='25',WI_TOTAL='35')
try:
 p=subprocess.run(['/Users/josh/.cache/rora-ios-tooling/wi',(root/(name+'.js')).read_text()],text=True,capture_output=True,timeout=40,env=env)
 (root/(name+'.json')).write_text(p.stdout)
 (root/(name+'.stderr.txt')).write_text(p.stderr)
 print(json.dumps({'name':name,'startedAt':start,'endedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'exitCode':p.returncode,'output':p.stdout}))
except subprocess.TimeoutExpired:
 out={'name':name,'startedAt':start,'endedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'timeout':True}
 (root/(name+'.json')).write_text(json.dumps(out,indent=2)+'\n'); print(json.dumps(out))

import subprocess,json,time,datetime,pathlib
E=pathlib.Path(__file__).resolve().parent
I='/Users/josh/.local/share/rora-ios-device/bin/iphone'
# Owner's bounded retry window; no passcode input and no application input.
deadline=datetime.datetime(2026,10,28,8,9,40,tzinfo=datetime.timezone.utc).timestamp()
for attempt in range(2,9):
 if time.time()>=deadline:break
 start=time.time();print('WDA START '+str(attempt),flush=True)
 try:
  p=subprocess.run([I,'start'],capture_output=True,text=True,timeout=min(95,deadline-time.time()))
  v={'attempt':attempt,'startUTC':datetime.datetime.fromtimestamp(start,datetime.timezone.utc).isoformat(),'returncode':p.returncode,'result':json.loads(p.stdout) if p.stdout.strip() else None}
 except subprocess.TimeoutExpired:
  v={'attempt':attempt,'startUTC':datetime.datetime.fromtimestamp(start,datetime.timezone.utc).isoformat(),'launcherTimeoutSeconds':95}
 status=json.loads(subprocess.check_output([I,'status'],text=True));v['status']=status
 (E/('wda-start'+str(attempt)+'.json')).write_text(json.dumps(v,indent=2)+'\n')
 if status.get('ok'):
  print('WDA READY '+str(attempt),flush=True);break
 print('WDA UNAVAILABLE '+str(attempt),flush=True)
 stopped=json.loads(subprocess.check_output([I,'stop'],text=True));(E/('wda-stop'+str(attempt)+'.json')).write_text(json.dumps(stopped,indent=2)+'\n')
 if attempt<8 and time.time()<deadline:time.sleep(min(30,deadline-time.time()))

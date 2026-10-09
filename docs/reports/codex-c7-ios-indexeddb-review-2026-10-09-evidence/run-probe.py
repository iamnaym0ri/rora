import subprocess,tempfile,os,signal,json,time,threading,http.server,selectors
from pathlib import Path
root=Path(__file__).resolve().parent
node='/Users/josh/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin/node'
class Handler(http.server.BaseHTTPRequestHandler):
 def do_GET(self):
  self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><title>Disposable IDB probe</title>')
 def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
results=[]
with tempfile.TemporaryDirectory(prefix='rora-c7-idb-') as profile:
 for i in range(3):
  cmd=[node,str(root/'probe.cjs'),profile,f'http://127.0.0.1:{server.server_port}', 'write',f'c7-synthetic-{i}']
  p=subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
  try:
   selector=selectors.DefaultSelector();selector.register(p.stdout,selectors.EVENT_READ)
   if not selector.select(50):raise RuntimeError('No bounded commit acknowledgement')
   line=p.stdout.readline();ack=json.loads(line);received=time.monotonic()
   assert ack['durability']=='strict' and ack['events']==['request-success','transaction-complete']
   os.killpg(p.pid,signal.SIGKILL);killed=time.monotonic();p.wait(timeout=10)
   readcmd=cmd.copy();readcmd[-2]='read'
   r=subprocess.run(readcmd,capture_output=True,text=True,timeout=50,check=True)
   restored=json.loads(r.stdout.strip());assert restored['exactMatch'] and restored['abortedRecordAbsent']
   results.append({'cycle':i+1,'ack':ack,'kill':'SIGKILL isolated process group, no context.close','ackReceiptToKillMs':(killed-received)*1000,'restored':restored})
   print('PASS cycle',i+1,flush=True)
  finally:
   if p.poll() is None:os.killpg(p.pid,signal.SIGKILL);p.wait()
server.shutdown();server.server_close()
(root/'webkit-persistence-results.json').write_text(json.dumps({'runtime':'Playwright desktop WebKit; not installed iOS WKWebView','cycles':results,'limitation':'Not power-loss, quota eviction, physical iOS force-stop or app-origin migration proof','profileDeleted':True},indent=2)+'\n')

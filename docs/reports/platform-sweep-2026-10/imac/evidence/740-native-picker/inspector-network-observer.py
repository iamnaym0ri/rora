"""One USB Inspector session per owned native review process; no daemon.
JSON-line input/output. Same read-only inspection and isolated scale as wi.py.
"""
import asyncio,json,sys,uuid,logging,warnings,pathlib,datetime
from urllib.parse import urlsplit
logging.disable(logging.CRITICAL);warnings.filterwarnings('ignore')
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService
async def main():
 inspector=WebinspectorService(lockdown=await create_using_usbmux());await inspector.connect()
 try:
  pages=await inspector.get_open_application_pages(timeout=3);pages=[p for p in pages if p.application.bundle=='com.rorasocial.app'];assert len(pages)==1
  session=await inspector.inspector_session(pages[0].application,pages[0].page);await session.runtime_enable()
  # Passive network observation only. Persist no headers, request bodies or unrelated response data.
  requests={}
  def emit(v):
   with (pathlib.Path(__file__).parent/'network.jsonl').open('a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),**v})+'\n')
  def requested(m):
   p=m['params'];q=p.get('request',{});u=urlsplit(q.get('url',''))
   if u.hostname=='api.rorasocial.com' and (u.path.startswith('/rora/') or u.path.startswith('/verses/')):
    requests[p['requestId']]={'path':u.path,'method':q.get('method')}
    emit({**requests[p['requestId']], 'phase':'requestWillBeSent','requestId':p['requestId'],'timestamp':p.get('timestamp'),'walltime':p.get('walltime'),'postDataByteLength':len(q['postData'].encode()) if 'postData' in q else None})
  def responded(m):
   p=m['params'];q=requests.get(p.get('requestId'))
   if q:emit({**q,'phase':'response','requestId':p['requestId'],'status':p.get('response',{}).get('status'),'timing':p.get('response',{}).get('timing')})
  def failed(m):
   p=m['params'];q=requests.get(p.get('requestId'))
   if q:emit({**q,'phase':'failed','requestId':p['requestId'],'failed':True,'cancelled':p.get('canceled',False),'errorType':p.get('type')})
  async def receipt(request_id):
   try:
    raw=await session.send_command('Network.getResponseBody',requestId=request_id)
    if session.target_id is not None:raw=json.loads(raw['params']['message']).get('result',{})
    d=json.loads(raw.get('body','{}'))
    emit({'path':requests.get(request_id,{}).get('path'),'receipt':{k:d.get(k) for k in ['id','postId','uploadId','operationId','status','code','ok','publicationState','publicationStatus','state','slot','source','mediaStageId','stageId'] if k in d},'nestedIds':{k:{f:v.get(f) for f in ['id','messageId','operationId','uploadId','state','publicationState','publicationStatus'] if f in v} for k,v in d.items() if isinstance(v,dict)},'responseKeys':list(d)})
   except Exception:emit({'reportReceiptRead':'unavailable'})
  def finished(m):
   rid=m['params'].get('requestId');q=requests.get(rid,{})
   if q:emit({**q,'phase':'finished','requestId':rid,'metrics':{k:v for k,v in m['params'].get('metrics',{}).items() if k in ['protocol','requestHeaderBytesSent','requestBodyBytesSent','responseHeaderBytesReceived','responseBodyBytesReceived','responseBodyDecodedSize']}})
   if q.get('method') in ['POST','DELETE']:asyncio.create_task(receipt(rid))
  session.response_methods.update({'Network.requestWillBeSent':requested,'Network.responseReceived':responded,'Network.loadingFailed':failed,'Network.loadingFinished':finished})
  await session.send_command('Network.enable')
  while True:
   line=await asyncio.to_thread(sys.stdin.readline)
   if not line:break
   js=json.loads(line);key='__review_'+uuid.uuid4().hex[:12]
   await session.runtime_evaluate(f"window.{key}=undefined;(async()=>{{ {js} }})().then(v=>window.{key}={{ok:true,result:v===undefined?null:v}},e=>window.{key}={{ok:false,error:String(e)}});0")
   for _ in range(200):
    out=await session.runtime_evaluate(f"window.{key}===undefined?'__pending__':JSON.stringify(window.{key})",return_by_value=True)
    if out!='__pending__':
     await session.runtime_evaluate(f'delete window.{key};0');print(out,flush=True);break
    await asyncio.sleep(.1)
   else:raise TimeoutError('Inspector result timed out')
 finally:await inspector.close()
asyncio.run(main())

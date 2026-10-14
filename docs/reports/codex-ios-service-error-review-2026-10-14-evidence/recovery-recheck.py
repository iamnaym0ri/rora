"""One existing Retry action, bounded native Web Inspector capture; sanitized at collection."""
import asyncio, base64, datetime, hashlib, json, logging, warnings
from pathlib import Path
from urllib.parse import urlparse
warnings.filterwarnings('ignore')
logging.disable(logging.CRITICAL)
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService

OUT=Path(__file__).parent/'iphone-recovery-recheck.json'
HEADERS={'date','content-type','x-request-id','x-railway-request-id','cf-ray','retry-after','access-control-allow-origin','access-control-allow-credentials','x-rora-client'}
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def safe_headers(headers):return {k.lower():v for k,v in headers.items() if k.lower() in HEADERS}
def unpack(response):
 if 'params' in response and 'message' in response['params']:response=json.loads(response['params']['message'])
 return response.get('result',response)

async def main():
 result={'startedAtUtc':now(),'action':'One existing legal-status Try again; GET only, no policy acceptance or login','requests':[]}
 inspector=None; session=None
 try:
  lockdown=await create_using_usbmux(autopair=False)
  inspector=WebinspectorService(lockdown=lockdown);await inspector.connect()
  pages=[p for p in await inspector.get_open_application_pages(timeout=3) if p.application.bundle=='com.rorasocial.app']
  assert pages,'No Rora inspector page'
  session=await inspector.inspector_session(pages[0].application,pages[0].page);await session.runtime_enable()
  async def cookies():
   try:
    data=unpack(await asyncio.wait_for(session.send_command('Page.getCookies'),3))
    if 'cookies' not in data:return {'available':False,'reason':'Page.getCookies did not return cookies'}
    return {'available':True,'session':[{'domain':c.get('domain'),'path':c.get('path'),'httpOnly':c.get('httpOnly'),'secure':c.get('secure'),'sameSite':c.get('sameSite'),'expires':c.get('expires'),'sha256':hashlib.sha256(str(c.get('value','')).encode()).hexdigest()} for c in data['cookies'] if c.get('name')=='connect.sid' and 'rorasocial.com' in c.get('domain','')]}
   except Exception as error:return {'available':False,'errorType':type(error).__name__}
  result['sessionBefore']=await cookies()
  pending={}; complete=asyncio.Event()
  def request(event):
   p=event['params'];r=p.get('request',{});url=urlparse(r.get('url',''))
   if url.hostname!='api.rorasocial.com' or url.path not in ['/rora/main/legal/consent-status','/rora/main/feed/joined-verses','/rora/main/friends-corner','/rora/main/verses/metadata']:return
   entry={'atUtc':now(),'requestId':p['requestId'],'method':r.get('method'),'origin':f'{url.scheme}://{url.netloc}','path':url.path,'headers':safe_headers(r.get('headers',{}))}
   cookie=next((v for k,v in r.get('headers',{}).items() if k.lower()=='cookie'),None)
   entry['cookieHeaderExposed']=cookie is not None
   if cookie is not None:entry['cookieHeaderSha256']=hashlib.sha256(cookie.encode()).hexdigest();entry['sessionCookieSent']='connect.sid=' in cookie
   pending[p['requestId']]=entry;result['requests'].append(entry)
  def response(event):
   p=event['params'];entry=pending.get(p['requestId'])
   if entry is None:return
   r=p['response'];entry.update({'responseAtUtc':now(),'status':r.get('status'),'statusText':r.get('statusText'),'headersReceived':safe_headers(r.get('headers',{})),'mimeType':r.get('mimeType'),'source':r.get('source'),'protocol':r.get('protocol')})
   entry['setCookieHeaderPresent']=any(k.lower()=='set-cookie' for k in r.get('headers',{}))
   # Certificates and full headers are deliberately not retained.
  def finished(event):
   p=event['params'];entry=pending.get(p['requestId'])
   if entry is not None:entry['finishedAtUtc']=now();complete.set()
  def failed(event):
   p=event['params'];entry=pending.get(p['requestId'])
   if entry is not None:entry['networkFailure']={k:p.get(k) for k in ['errorText','canceled']};complete.set()
  session.response_methods.update({'Network.requestWillBeSent':request,'Network.responseReceived':response,'Network.loadingFinished':finished,'Network.loadingFailed':failed})
  await session.send_command('Network.enable')
  result['activation']=await session.runtime_evaluate("(()=>{const gate=[...document.querySelectorAll('.legal-gate-overlay')].find(x=>x.querySelector('h2')?.textContent==='Unable to check account status');const b=gate&&[...gate.querySelectorAll('button')].find(x=>x.textContent.trim()==='Try again'&&!x.disabled);if(!b)return JSON.stringify({clicked:false});const before={clicked:true,path:location.pathname,online:navigator.onLine,code:gate.dataset.accountCode,title:gate.querySelector('h2')?.textContent,deviceAt:new Date().toISOString()};b.click();return JSON.stringify(before)})()",return_by_value=True)
  assert json.loads(result['activation'])['clicked'],'No available existing Retry'
  await asyncio.wait_for(complete.wait(),16)
  await asyncio.sleep(2)
  for entry in list(result['requests']):
   if 'status' not in entry:continue
   body=unpack(await asyncio.wait_for(session.send_command('Network.getResponseBody',requestId=entry['requestId']),3))
   if 'body' in body:
    value=body['body'];value=base64.b64decode(value).decode() if body.get('base64Encoded') else value
    try:
     value=json.loads(value);entry['body']={k:value[k] for k in ['code','message','dependency','retryable','retryAfterSeconds','requestId','acceptedAll'] if k in value}
     if isinstance(value.get('user'),dict):entry['accountId']=value['user'].get('id')
    except (ValueError,TypeError):entry['bodyFormat']='non-json'
  result['sessionAfter']=await cookies()
  result['sessionUnchanged']=result['sessionBefore']==result['sessionAfter'] if result['sessionBefore'].get('available') and result['sessionBefore'].get('session') else None
  result['finalUi']=await session.runtime_evaluate("JSON.stringify({path:location.pathname,online:navigator.onLine,gate:(()=>{const e=document.querySelector('[data-account-status]');return e?{status:e.dataset.accountStatus,code:e.dataset.accountCode,title:e.querySelector('h2')?.textContent}:null})(),diagnosticKeys:Object.keys(window).filter(k=>/^__wi_/.test(k))})",return_by_value=True)
 except Exception as error:
  result['captureError']={'type':type(error).__name__,'message':str(error)[:200]}
 finally:
  if session:
   try:await asyncio.wait_for(session.send_command('Network.disable'),2);result['networkCaptureDisabled']=True
   except Exception:result['networkCaptureDisabled']=False
  if inspector:await inspector.close();result['inspectorClosed']=True
  result['finishedAtUtc']=now();OUT.write_text(json.dumps(result,indent=2)+'\n')
  print(json.dumps(result))

asyncio.run(asyncio.wait_for(main(),45))

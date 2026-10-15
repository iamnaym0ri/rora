import asyncio,datetime,hashlib,json,logging,sys,warnings
from pathlib import Path
warnings.filterwarnings('ignore');logging.disable(logging.CRITICAL)
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService
async def main():
 inspector=None
 try:
  lockdown=await create_using_usbmux(autopair=False)
  inspector=WebinspectorService(lockdown=lockdown);await inspector.connect()
  pages=[p for p in await inspector.get_open_application_pages(timeout=3) if p.application.bundle=='com.rorasocial.app']
  assert len(pages)==1,'Expected one Rora page'
  session=await inspector.inspector_session(pages[0].application,pages[0].page)
  raw=await asyncio.wait_for(session.send_command('Page.getCookies'),5)
  if 'params' in raw and 'message' in raw['params']:raw=json.loads(raw['params']['message'])
  data=raw.get('result',raw)
  assert 'cookies' in data,'Cookie inspection unavailable'
  rows=[{k:c.get(k) for k in ['domain','path','httpOnly','secure','sameSite','expires']}|{'sha256':hashlib.sha256(str(c.get('value','')).encode()).hexdigest()} for c in data['cookies'] if c.get('name')=='connect.sid' and 'rorasocial.com' in c.get('domain','')]
  assert rows,'No authenticated session cookie observed'
  result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'session':rows,'valuesRetained':False}
 finally:
  if inspector:await inspector.close()
 result['inspectorClosed']=True
 Path(sys.argv[1]).write_text(json.dumps(result,indent=2)+'\n');print(json.dumps({'sessionCount':len(rows),'inspectorClosed':True}))
asyncio.run(asyncio.wait_for(main(),25))

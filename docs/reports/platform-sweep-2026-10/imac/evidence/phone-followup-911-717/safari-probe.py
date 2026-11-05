"""Feature detection on one task-owned neutral Safari tab. Never inspect other tab content."""
import asyncio,json,sys,warnings,logging
from pathlib import Path
warnings.filterwarnings('ignore');logging.disable(logging.CRITICAL)
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService
E=Path(__file__).resolve().parent
A=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-phone-followup-911-717')
URL='https://example.com/#rora-sweep-911-imac-mvvleg5i-q3tpw'
async def main():
 inspector=WebinspectorService(lockdown=await create_using_usbmux());await inspector.connect()
 try:
  pages=[p for p in await inspector.get_open_application_pages(timeout=3) if p.application.bundle=='com.apple.mobilesafari']
  if sys.argv[1]=='before':
   (A/'private/safari-before.json').write_text(json.dumps([{'pid':p.application.pid,'page':p.page.id_,'url':p.page.web_url} for p in pages],indent=2)+'\n')
   print(json.dumps({'safariInspectablePageCountBefore':len(pages)}));return
  target=[p for p in pages if p.page.web_url==URL];assert len(target)==1,'task-owned neutral Safari tab not found'
  p=target[0];old=json.loads((A/'private/safari-before.json').read_text());assert not any(x['pid']==p.application.pid and x['page']==p.page.id_ for x in old),'target is not a new tab'
  session=await inspector.inspector_session(p.application,p.page);await session.runtime_enable()
  js=Path('docs/reports/platform-sweep-2026-10/imac/evidence/native-r3-age/encoded-transform-probe.js').read_text()
  r=json.loads(await session.runtime_evaluate('JSON.stringify((()=>{'+js+'})())',return_by_value=True));r['taskOwnedNewTab']=True
  (E/'safari-capabilities.json').write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
 finally:await inspector.close()
asyncio.run(asyncio.wait_for(main(),timeout=45))

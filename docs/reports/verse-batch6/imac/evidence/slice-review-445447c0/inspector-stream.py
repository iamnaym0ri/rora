"""One USB Inspector session per owned native review process; no daemon.
JSON-line input/output. Same read-only inspection and isolated scale as wi.py.
"""
import asyncio,json,sys,uuid,logging,warnings
logging.disable(logging.CRITICAL);warnings.filterwarnings('ignore')
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService
async def main():
 inspector=WebinspectorService(lockdown=await create_using_usbmux());await inspector.connect()
 try:
  pages=await inspector.get_open_application_pages(timeout=3);pages=[p for p in pages if p.application.bundle=='com.rorasocial.app'];assert len(pages)==1
  session=await inspector.inspector_session(pages[0].application,pages[0].page);await session.runtime_enable()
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

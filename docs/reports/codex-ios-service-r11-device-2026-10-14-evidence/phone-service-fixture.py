"""One device-local GET response fixture; no production fault or social request.

WebKit intercepts exactly one Feed GET before transmission. All later requests
continue normally. No account/auth response, cookie, storage or setting is edited.
"""
import asyncio, datetime, json, logging, warnings
from pathlib import Path
from urllib.parse import urlparse
warnings.filterwarnings('ignore')
logging.disable(logging.CRITICAL)
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService

OUT = Path(__file__).parent / 'phone-service-fixture.json'
PATTERN = r'^https://api\.rorasocial\.com/rora/main/feed/joined-verses(?:\?.*)?$'
def now(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def unpack(raw):
    if 'params' in raw and 'message' in raw['params']: raw = json.loads(raw['params']['message'])
    if raw.get('error'): raise RuntimeError(str(raw['error'])[:180])
    return raw.get('result', raw)

async def main():
    result = {'R': '718d27d625d889d4d29ff77396d7c0a43f892605', 'startedAt': now(),
              'scope': 'One locally intercepted Feed GET503, actual installed modal; real safe-read recovery. No production fault.',
              'requests': [], 'fixtureCount': 0, 'trustedTouch': False}
    inspector = None; session = None; tasks = []; ready = asyncio.Event(); recovered = asyncio.Event()
    armed = False; fixture_error = None
    try:
        lockdown = await create_using_usbmux(autopair=False)
        inspector = WebinspectorService(lockdown=lockdown); await inspector.connect()
        pages = [p for p in await inspector.get_open_application_pages(timeout=3) if p.application.bundle == 'com.rorasocial.app']
        assert len(pages) == 1, 'Expected one Rora page'
        session = await inspector.inspector_session(pages[0].application, pages[0].page)
        await session.runtime_enable()
        async def cmd(method, **kw): return unpack(await asyncio.wait_for(session.send_command(method, **kw), 4))
        async def ui(expression): return json.loads(await asyncio.wait_for(session.runtime_evaluate('JSON.stringify('+expression+')', return_by_value=True), 4))
        async def wait_ui(expression):
            for _ in range(35):
                if await ui(expression): return
                await asyncio.sleep(.15)
            raise RuntimeError('UI condition timeout: '+expression[:100])
        initial = await ui("({origin:location.origin,path:location.pathname,editable:document.activeElement?.matches('input,textarea,[contenteditable=true]'),dialogs:document.querySelectorAll('[role=dialog]').length})")
        assert initial['origin'] == 'capacitor://app.rorasocial.com' and not initial['editable'] and initial['dialogs'] == 0
        result['initial'] = initial
        async def intercept(event):
            nonlocal armed, fixture_error
            p=event['params']; request=p.get('request', {}); parsed=urlparse(request.get('url',''))
            try:
                if not armed or request.get('method') != 'GET' or parsed.hostname != 'api.rorasocial.com' or parsed.path != '/rora/main/feed/joined-verses':
                    await cmd('Network.interceptContinue', requestId=p['requestId'], stage='request'); return
                armed=False
                await cmd('Network.interceptRequestWithResponse', requestId=p['requestId'], status=503,
                          statusText='Service Unavailable', mimeType='application/json', base64Encoded=False,
                          headers={'Content-Type':'application/json','Access-Control-Allow-Origin':'capacitor://app.rorasocial.com','Access-Control-Allow-Credentials':'true'},
                          content=json.dumps({'code':'database_unavailable','message':'Isolated device fixture'}))
                result['fixtureCount'] += 1
                await cmd('Network.setInterceptionEnabled', enabled=False)
                result['interceptionDisabledBeforeRetry']=True
                ready.set()
            except Exception as error:
                fixture_error=type(error).__name__+': '+str(error)[:180]; ready.set()
        def request(event):
            p=event['params']; r=p.get('request',{}); u=urlparse(r.get('url',''))
            if u.hostname=='api.rorasocial.com' and u.path=='/rora/main/feed/joined-verses':
                result['requests'].append({'requestId':p['requestId'],'method':r.get('method'),'path':u.path,'at':now()})
        def response(event):
            p=event['params'];r=p.get('response',{})
            entry=next((x for x in result['requests'] if x['requestId']==p['requestId']),None)
            if entry is not None:
                entry['status']=r.get('status'); entry['responseAt']=now()
                if r.get('status')==200: recovered.set()
        session.response_methods.update({'Network.requestIntercepted':lambda event:tasks.append(asyncio.create_task(intercept(event))),
                                         'Network.requestWillBeSent':request,'Network.responseReceived':response})
        await cmd('Network.enable')
        await cmd('Network.addInterception', url=PATTERN, stage='request', isRegex=True)
        await cmd('Network.setInterceptionEnabled', enabled=True); armed=True
        result['activation']=await ui("(()=>{const b=[...document.querySelectorAll('a,button')].find(n=>n.getClientRects().length&&(n.getAttribute('href')==='/main/feed'||(n.getAttribute('aria-label')||n.textContent.trim())==='Feed'));if(!b)throw Error('No existing Feed control');b.focus();b.click();return {label:'Feed',method:'inspector control activation, not trusted physical touch'}})()")
        await asyncio.wait_for(ready.wait(), 8)
        if fixture_error: raise RuntimeError(fixture_error)
        assert result['fixtureCount']==1
        await wait_ui("!!document.querySelector('.rora-service-dialog')?.contains(document.activeElement)")
        result['modal']=await ui("(()=>{const n=document.querySelector('.rora-service-dialog'),r=n.getBoundingClientRect(),svg=n.querySelector('[data-service-icon=x-eyes]');return {kind:n.dataset.serviceKind,title:n.querySelector('h2').textContent,body:n.querySelector('p').textContent,face:!!svg,viewBox:svg?.getAttribute('viewBox'),rect:{x:r.x,y:r.y,width:r.width,height:r.height},viewport:{width:innerWidth,height:innerHeight},focusInside:n.contains(document.activeElement),buttons:[...n.querySelectorAll('button')].map(b=>({text:b.textContent,width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height})),inert:document.querySelectorAll('[inert]').length}})()")
        assert result['modal']['title']=='Rora is temporarily unavailable' and result['modal']['face'] and result['modal']['focusInside']
        assert all(b['height']>=44 and b['width']>=44 for b in result['modal']['buttons'])
        await ui("(()=>{const b=[...document.querySelectorAll('.rora-service-dialog button')].find(n=>n.textContent==='Close');b.click();return true})()")
        await wait_ui("!document.querySelector('.rora-service-dialog')")
        result['closed']=await ui("({quietVisible:!!document.querySelector('.rora-service-resume:not([hidden])'),dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length,focus:document.activeElement?.getAttribute('aria-label')||document.activeElement?.textContent?.trim()?.slice(0,60),activeTag:document.activeElement?.tagName})")
        await ui("(()=>{const b=document.querySelector('.rora-service-resume');b.focus();b.click();return true})()")
        await wait_ui("!!document.querySelector('.rora-service-dialog')?.contains(document.activeElement)")
        await ui("(()=>{const b=[...document.querySelectorAll('.rora-service-dialog button')].find(n=>n.textContent==='Try again');b.click();return true})()")
        await asyncio.wait_for(recovered.wait(), 8)
        await wait_ui("!document.querySelector('.rora-service-dialog')&&!document.querySelector('.rora-service-resume')&&document.querySelectorAll('.main-recipe-card,.main-post-card').length>0")
        result['recovered']=await ui("({path:location.pathname,cards:document.querySelectorAll('.main-recipe-card,.main-post-card').length,dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length,serviceNotice:!!document.querySelector('.rora-service-dialog,.rora-service-resume'),horizontalOverflow:document.documentElement.scrollWidth>innerWidth})")
        assert all(x['method']=='GET' for x in result['requests'])
        result['pass']=True
    except Exception as error:
        result['pass']=False;result['error']={'type':type(error).__name__,'message':str(error)[:250]}
    finally:
        if session:
            for method,kw in [('Network.setInterceptionEnabled',{'enabled':False}),('Network.removeInterception',{'url':PATTERN,'stage':'request','isRegex':True}),('Network.disable',{})]:
                try: unpack(await asyncio.wait_for(session.send_command(method,**kw),3));result[method]='cleaned'
                except Exception as error:result[method]='cleanup response: '+type(error).__name__
        for task in tasks:
            if not task.done(): task.cancel()
        if inspector: await inspector.close();result['inspectorClosed']=True
        result['finishedAt']=now();OUT.write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))

asyncio.run(asyncio.wait_for(main(),55))

"""Bounded actual WKWebView observation; no typed characters or social writes."""
import asyncio, base64, datetime, json, logging, warnings
from pathlib import Path
warnings.filterwarnings('ignore'); logging.disable(logging.CRITICAL)
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.services.webinspector import WebinspectorService
BASE = Path(__file__).parent
def unpack(raw):
    if 'params' in raw and 'message' in raw['params']: raw = json.loads(raw['params']['message'])
    if raw.get('error'): raise RuntimeError(str(raw['error'])[:180])
    return raw.get('result', raw)
SNAP = """(()=>{const s=document.querySelector('.main-comments-sheet'),t=s?.querySelector('.main-comments-input-row textarea'),b=s?.querySelector('.main-mobile-sheet-body');if(!t)return {sheet:!!s};const c=getComputedStyle(t);return {sheet:true,at:performance.now(),rect:t.getBoundingClientRect().toJSON(),sheetRect:s.getBoundingClientRect().toJSON(),bodyRect:b.getBoundingClientRect().toJSON(),focused:document.activeElement===t,textLength:t.value.length,selection:[t.selectionStart,t.selectionEnd],font:c.font,fontSize:c.fontSize,lineHeight:c.lineHeight,padding:c.padding,boxSizing:c.boxSizing,transform:getComputedStyle(s).transform,willChange:getComputedStyle(s).willChange,fontStatus:document.fonts.status,viewport:{height:innerHeight,visualHeight:visualViewport?.height,offsetTop:visualViewport?.offsetTop},keyboard:document.querySelector('.main-shell-root')?.getAttribute('data-mobile-keyboard'),images:[...s.querySelectorAll('.main-media-comment-head img')].map(i=>({host:(()=>{try{return new URL(i.currentSrc||i.src).hostname}catch{return null}})(),state:i.dataset.mediaState,complete:i.complete,width:i.naturalWidth})),nameFont:s.querySelector('.main-media-comment-head p')?getComputedStyle(s.querySelector('.main-media-comment-head p')).font:null,bodyFont:s.querySelector('.main-media-comment-text')?getComputedStyle(s.querySelector('.main-media-comment-text')).font:null};})()"""
async def main():
    out={'startedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'R':'8de78a8b100e91055ed02401c9864bdb53af21c2','trustedTouch':False,'typedCharacters':0,'samples':[]}
    inspector=None;session=None
    try:
        inspector=WebinspectorService(lockdown=await create_using_usbmux(autopair=False));await inspector.connect()
        pages=[p for p in await inspector.get_open_application_pages(timeout=3) if p.application.bundle=='com.rorasocial.app'];assert len(pages)==1
        session=await inspector.inspector_session(pages[0].application,pages[0].page);await session.runtime_enable()
        async def ui(expr):return json.loads(await asyncio.wait_for(session.runtime_evaluate('JSON.stringify('+expr+')',return_by_value=True),4))
        boundary=await ui("({dialogs:document.querySelectorAll('[role=dialog]').length,editable:document.activeElement?.matches('input,textarea,[contenteditable=true]')})")
        assert boundary['dialogs']==0 and not boundary['editable']
        await session.runtime_evaluate("window.__fb3JournalBefore=localStorage.getItem('rora.recovery.v1');0")
        out['activation']=await ui("(()=>{const b=[...document.querySelectorAll('.main-media-tile-action')].find(b=>/^\\d+ comments?$/.test(b.getAttribute('aria-label')||''));if(!b)throw Error('No existing Aesthetic comments control');b.focus();b.click();return {label:b.getAttribute('aria-label')};})()")
        for _ in range(15):
            state=await ui(SNAP)
            if state.get('sheet'):break
            await asyncio.sleep(.1)
        out['samples'].append({'phase':'entry',**state});assert state.get('sheet')
        await asyncio.sleep(.6);out['samples'].append({'phase':'settled',**await ui(SNAP)})
        result=unpack(await asyncio.wait_for(session.send_command('Runtime.evaluate',expression="document.querySelector('.main-comments-input-row textarea').focus({preventScroll:true});true",returnByValue=True,emulateUserGesture=True),4))
        out['emulatedUserGestureFocusAccepted']=not result.get('wasThrown',False)
        out['samples'].append({'phase':'immediate-focus',**await ui(SNAP)})
        await asyncio.sleep(.8);out['samples'].append({'phase':'after-keyboard-settle',**await ui(SNAP)})
        latest=out['samples'][-1]
        if latest['textLength']==0:
            r=latest['rect']
            try:
                snap=unpack(await asyncio.wait_for(session.send_command('Page.snapshotRect',x=r['x'],y=r['y'],width=r['width'],height=r['height'],coordinateSystem='Viewport'),4))
                data=snap.get('dataURL')
                if data and data.startswith('data:image/png;base64,'):
                    (BASE/'empty-composer.png').write_bytes(base64.b64decode(data.split(',',1)[1]));out['emptyComposerScreenshot']=True
                else:out['snapshotResult']='No PNG dataURL'
            except Exception as error:out['snapshotError']=type(error).__name__
        out['observed']=True
    except Exception as error:out['error']={'type':type(error).__name__,'message':str(error)[:180]}
    finally:
        if session:
            try:
                out['journalUnchanged']=await session.runtime_evaluate("window.__fb3JournalBefore===localStorage.getItem('rora.recovery.v1')",return_by_value=True)
                await session.runtime_evaluate("document.querySelector('.main-comments-sheet [aria-label=Close]')?.click();delete window.__fb3JournalBefore;0")
                await asyncio.sleep(.6)
                out['cleanup']=json.loads(await session.runtime_evaluate("JSON.stringify({dialogs:document.querySelectorAll('[role=dialog]').length,inert:document.querySelectorAll('[inert]').length,editor:document.activeElement?.matches('input,textarea'),journalSlotRemoved:!('__fb3JournalBefore' in window),keyboard:document.querySelector('.main-shell-root')?.getAttribute('data-mobile-keyboard')})",return_by_value=True))
            except Exception as error:out['cleanupError']=type(error).__name__
        if inspector:await inspector.close();out['inspectorClosed']=True
        out['finishedAt']=datetime.datetime.now(datetime.timezone.utc).isoformat();(BASE/'caret-observation.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps({'observed':out.get('observed'),'error':out.get('error'),'screenshot':out.get('emptyComposerScreenshot'),'journalUnchanged':out.get('journalUnchanged'),'inspectorClosed':out.get('inspectorClosed')}))
asyncio.run(asyncio.wait_for(main(),45))

/* eslint-disable react-refresh/only-export-components -- Local synthetic-account fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { VerseContext } from '../../src/verseContext.js';
import CommandPanelDesignSection from '../../src/blocks/features/commandPanelDesignSection.jsx';
import CommandPanelResourcesSection from '../../src/blocks/features/commandPanelResourcesSection.jsx';
import MainComposerOverlay from '../../src/main/composer/MainComposerOverlay.jsx';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/main/main.css';
import '../../src/main/mainShell.css';
import '../../src/verse-channel-hub.css';
import './verse-cp02-prototype.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const account=999;
const query = new URLSearchParams(location.search), phase = query.get('phase') || 'checking', surface = query.get('surface') || 'main';
const review = phase === 'checking' ? { status: 'in_review', stage: 'automated', admission: { state: 'checking' } } : phase === 'human' ? { status: 'in_review', stage: 'human', admission: { state: 'awaiting_review' } } : phase === 'legacy' ? { status: 'in_review' } : null;
let visualPending = phase === 'lost' ? {} : { hero: { admission: { state: phase === 'human' ? 'awaiting_review' : phase } } };
const liveImage = '/tests/fixtures/cs1-shape.svg';
localStorage.clear(); sessionStorage.clear();
nativeSessionBoundary.reset(account);
window.fixtureStore=recoveryStore;
window.fixtureDraft=()=>recoveryStore.get(account,'draft:main-composer:1');
window.fixtureAction=()=>recoveryStore.get(account,'action:main-composer:1');
window.fixtureCalls=[];
window.fixtureMode='success';window.fixtureCode=new URLSearchParams(location.search).get('code')||'file_too_large_to_check';
recoveryStore.put(account,'unrelated',{text:'preserve'});
axios.defaults.baseURL=location.origin;
const fetchLocal = window.fetch.bind(window);
window.fetch = (input, options) => String(input).endsWith('/rora/main/csrf')
  ? Promise.resolve(new Response(JSON.stringify({ csrfToken: 'local-fixture-only' }), { headers: { 'Content-Type': 'application/json' } }))
  : fetchLocal(input, options);
axios.defaults.adapter=async config=>{
  const answer=(data,status=200)=>({data,status,headers:{},config});
  const fail=(code,status=400)=>{throw new axios.AxiosError('Transport detail','ERR_BAD_RESPONSE',config,null,{status,data:{code,error:'Provider detail must stay hidden'},config,headers:{}});};
  if (config.url.endsWith('/design/visuals')) {
    window.fixtureCalls.push({ kind: config.method, url: config.url });
    if (config.method === 'get') return answer({ showcase: { heroImageUrl: liveImage }, pending: visualPending });
    visualPending = { hero: { admission: { state: 'checking', since: '2026-10-31T10:00:00Z' } } };
    if (phase === 'lost') throw new axios.AxiosError('Synthetic lost receipt', 'ERR_NETWORK', config);
    return answer({ pending: true, _moderation: { admission: { state: 'checking' } } }, 202);
  }
  if (config.method === 'get' && config.url.endsWith('/resources')) {
    window.fixtureCalls.push({ kind: config.method, url: config.url });
    return answer({ resources: [], nextCursor: null, viewer: { canCreate: true, canManage: true },
      pendingMine: phase === 'unavailable' ? null : ['checking', 'awaiting_review', 'queued', 'not_queued', 'refused', 'withdrawn'].map((state, i) => ({ id: String(i), title: `Fixture upload ${i + 1}`, admission: { state } })), pendingMineState: phase === 'unavailable' ? 'unavailable' : phase === 'partial' ? 'partial' : 'ready' });
  }
  const isWrite=config.url==='/rora/main/content/create'&&config.method==='post';
  if(isWrite){
    window.fixtureCalls.push({kind:'post',id:config.headers.get('Idempotency-Key'),fields:[...config.data].filter(([,v])=>!(v instanceof File)),files:config.data.getAll('media').map(f=>f.name)});
    if(window.fixtureDelay)await new Promise(resolve=>{window.fixtureRelease=resolve;});
    if(window.fixtureMode==='refused')return fail(window.fixtureCode);
    if(window.fixtureMode==='unknown')return fail('media_upload_transient',503);
    return answer({id:999,postType:'post',review},201);
  }
  if(config.url.startsWith('/rora/main/actions/')){
    window.fixtureCalls.push({kind:'status',url:config.url});
    if(window.fixtureStatus==='confirmed')return answer({result:{id:999,postType:'post',review}});
    return fail('operation_not_found',404);
  }
  if(config.method==='get'&&config.url==='/rora/main/messages/contacts')return answer({contacts:[]});
  throw Error(`Unexpected fixture API: ${config.method} ${config.url}`);
};
function Fixture(){
  const[open,setOpen]=useState(true);
  window.fixtureSetOpen=setOpen;
  return surface === 'design' ? <CommandPanelDesignSection /> : surface === 'resources' ? <CommandPanelResourcesSection /> : open?<MainComposerOverlay open mobileMode onClose={()=>setOpen(false)}/>:<button onClick={()=>setOpen(true)}>Fixture reopen</button>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{user:{id:account}}}><VerseContext.Provider value={{ verseId: '9999', currentUserRole: 'owner', ownerUserId: account, userSubAccount: { user_id: account }, verseRuntime: { userId: account }, routeState: {} }}>
  <main className={surface === 'main' ? '' : 'cp-prototype rora-verse-runtime'} data-recipe="reader" data-verse-phone="true" style={{maxWidth: 700, margin: 'auto', padding: 12}}>
    <div className={surface === 'main' ? '' : 'cp-prototype-body v-command-panel-body'}><Fixture/></div>
  </main>
</VerseContext.Provider></AuthContext.Provider></BrowserRouter>);

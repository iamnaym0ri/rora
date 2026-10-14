import React, {useCallback, useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {useRef} from 'react';
import useModalFocus from '../../../src/main/mobile/useModalFocus.js';
import {MemoryRouter, Route, Routes} from 'react-router';
import axios from '../../../src/axios.jsx';
import AuthProvider from '../../../src/Auth.jsx';
import Protect from '../../../src/pages/Components/protect.jsx';
import ServiceNoticeHost from '../../../src/platform/ServiceNoticeHost.jsx';
import useServiceReadRecovery from '../../../src/platform/useServiceReadRecovery.js';
import {serviceNotices} from '../../../src/api/serviceNoticeStore.js';
import {classifyServiceError} from '../../../src/api/serviceError.js';
import {MobileBottomSheet} from '../../../src/main/mobile/MobileOverlayPrimitives.jsx';
import {useAuth} from '../../../src/useAuth.js';
import {nativeSessionBoundary} from '../../../src/platform/sessionBoundary.js';
import '../../../src/index.css';
import '../../../src/main/main.css';

const requests=[], outcomes=new Map(), held=new Map();
const probe=window.__serviceProbe={requests,outcomes,held,store:serviceNotices,set(path,outcome){outcomes.set(path,outcome);},reset(){serviceNotices.reset();requests.length=0;outcomes.clear();},fail(path,kind='service',method='get'){
  const error=kind==='service'?{response:{status:503,data:{code:'database_unavailable'}}}:{code:'ERR_NETWORK'};
  const details=classifyServiceError(error,{confirmedOffline:kind==='offline'});serviceNotices.fail(serviceNotices.begin({path,method}),details);
},sessionReset(){nativeSessionBoundary.reset(null,{reason:'session_ended'});}};
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
  const path=new URL(config.url,location.origin).pathname;
  requests.push({path,method:config.method,body:config.data||null});
  let outcome=outcomes.get(path);
  if(outcome==='hold') outcome=await new Promise(resolve=>held.set(path,resolve));
  if(outcome==='network'||outcome==='timeout')throw Object.assign(Error('Network Error'),{config,code:outcome==='timeout'?'ECONNABORTED':'ERR_NETWORK'});
  const status=Number(outcome)||200;
  const data=status>=500?{code:'database_unavailable',message:'Private diagnostics must not appear'}
    :status===401?{code:'not_authenticated',message:'Sign in to continue'}
    :status===403?{code:'forbidden',message:'Permission denied'}
    :status===429?{code:'rate_limited',message:'Please wait before trying again'}
    :status===422?{code:'validation_error',message:'Check this value'}
    :path.endsWith('/me')?{user:{id:90001,username:'fixture'}}
    :path.endsWith('/consent-status')?{acceptedAll:true}
    :path.startsWith('/rora/main/actions/')?{state:'committed',result:{interaction:{id:'fixture-canonical',postId:'fixture-work'}}}:{};
  const response={status,data,config,headers:{}};
  if(status>=400)throw Object.assign(Error('Request failed'),{config,response});
  return response;
};

function Successor({onClose}) {
  const ref=useRef(null);
  useModalFocus({active:true,containerRef:ref,onEscape:onClose,returnFocus:()=>document.querySelector('#nested')});
  return createPortal(<div data-testid="successor-layer"><section ref={ref} role="dialog" aria-modal="true" aria-label="Successor portal" tabIndex={-1}><button onClick={onClose}>Close successor</button></section></div>,document.body);
}
function View(){
  const [content,setContent]=useState('Available content'),[draft,setDraft]=useState('Retained fixture draft'),[nested,setNested]=useState(false),[error,setError]=useState('');
  const [portal,setPortal]=useState(false);
  const load=useCallback(async()=>{try{await axios.get('/fixture/feed');setContent('Recovered content');setError('');}catch(e){setError(e.message);}},[]);
  useServiceReadRecovery('/fixture/feed',load);
  useEffect(()=>{probe.load=load;probe.nested=setNested;probe.portal=setPortal;},[load]);
  return <main id="fixture-background" style={{padding:24}}>
    <p data-testid="content">{content}</p><p data-testid="error">{error}</p>
    <button id="read" onClick={load}>Read Feed</button>
    <button id="mutation" onClick={()=>axios.post('/fixture/comment',{operationId:'isolated-operation-1',text:'Fixture only'},{headers:{'Idempotency-Key':'isolated-operation-1'}}).catch(()=>{})}>Comment attempt</button>
    <button id="nested" onClick={()=>setNested(true)}>Open comments</button>
    <textarea aria-label="Draft" value={draft} onChange={e=>setDraft(e.target.value)} />
    <MobileBottomSheet open={nested} title="Existing comments" onClose={()=>setNested(false)} returnFocus={()=>document.querySelector('#nested')} labelledBy="fixture-comments"><textarea aria-label="Reply" defaultValue="Retained reply" /></MobileBottomSheet>
    {portal?<Successor onClose={()=>setPortal(false)}/>:null}
  </main>;
}
function AuthView(){const auth=useAuth();probe.auth=auth;return <Protect><View/></Protect>;}
const authMode=new URLSearchParams(location.search).has('auth');
if(authMode){outcomes.set('/rora/main/me',503);}
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/main/feed']}>
  {authMode?<AuthProvider><Routes><Route path="/main/feed" element={<AuthView/>}/><Route path="/login" element={<p data-testid="login">Sign in</p>}/></Routes></AuthProvider>
    :<><ServiceNoticeHost/><View/></>}
</MemoryRouter>);

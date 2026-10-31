/* eslint-disable react-refresh/only-export-components -- Local synthetic-account fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import MainComposerOverlay from '../../src/main/composer/MainComposerOverlay.jsx';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/main/main.css';
import '../../src/main/mainShell.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const account=999;
nativeSessionBoundary.reset(account);
window.fixtureStore=recoveryStore;
window.fixtureDraft=()=>recoveryStore.get(account,'draft:main-composer:1');
window.fixtureAction=()=>recoveryStore.get(account,'action:main-composer:1');
window.fixtureCalls=[];
window.fixtureMode='refused';window.fixtureCode=new URLSearchParams(location.search).get('code')||'file_too_large_to_check';
recoveryStore.put(account,'unrelated',{text:'preserve'});
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
  const answer=(data,status=200)=>({data,status,headers:{},config});
  const fail=(code,status=400)=>{throw new axios.AxiosError('Transport detail','ERR_BAD_RESPONSE',config,null,{status,data:{code,error:'Provider detail must stay hidden'},config,headers:{}});};
  const isWrite=config.url==='/rora/main/content/create'&&config.method==='post';
  if(isWrite){
    window.fixtureCalls.push({kind:'post',id:config.headers.get('Idempotency-Key'),fields:[...config.data].filter(([,v])=>!(v instanceof File)),files:config.data.getAll('media').map(f=>f.name)});
    if(window.fixtureDelay)await new Promise(resolve=>{window.fixtureRelease=resolve;});
    if(window.fixtureMode==='refused')return fail(window.fixtureCode);
    if(window.fixtureMode==='unknown')return fail('media_upload_transient',503);
    return answer({id:999,postType:'post',review:{status:'in_review'}},201);
  }
  if(config.url.startsWith('/rora/main/actions/')){
    window.fixtureCalls.push({kind:'status',url:config.url});
    if(window.fixtureStatus==='confirmed')return answer({result:{id:999,postType:'post',review:{status:'in_review'}}});
    return fail('operation_not_found',404);
  }
  if(config.method==='get'&&config.url==='/rora/main/messages/contacts')return answer({contacts:[]});
  throw Error(`Unexpected fixture API: ${config.method} ${config.url}`);
};
function Fixture(){
  const[open,setOpen]=useState(true);
  window.fixtureSetOpen=setOpen;
  return open?<MainComposerOverlay open mobileMode onClose={()=>setOpen(false)}/>:<button onClick={()=>setOpen(true)}>Fixture reopen</button>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{user:{id:account}}}><Fixture/></AuthContext.Provider></BrowserRouter>);

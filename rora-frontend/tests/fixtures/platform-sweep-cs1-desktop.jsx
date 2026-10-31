/* eslint-disable react-refresh/only-export-components -- Local synthetic-account fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import PostCuration from '../../src/blocks/features/overlays/postCuration.jsx';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const account=999,verseId=998,query=new URLSearchParams(location.search),postId=query.get('postId')||'';
nativeSessionBoundary.reset(account);
window.fixtureStore=recoveryStore;
window.fixtureDraft=()=>recoveryStore.get(account,`draft:aesthetic-desktop:${verseId}:${postId||'new'}`);
window.fixtureCalls=[];window.fixtureIntents=[];window.fixtureMode='refused';
window.fixtureCode=query.get('code')||'file_too_large_to_check';
window.fixtureRetire=()=>nativeSessionBoundary.reset(null);
window.fixtureRevoked=[];
const revoke=URL.revokeObjectURL.bind(URL);
URL.revokeObjectURL=url=>{window.fixtureRevoked.push(url);revoke(url);};
recoveryStore.put(account,'unrelated',{text:'preserve'});
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
  const answer=data=>({data,status:200,headers:{},config});
  if(config.method==='get'&&config.url==='/verses/aesthetic/posts/get')return answer({post:{id:997,caption:'[sweep-test] existing caption',media:[{id:'existing',url:'/tests/fixtures/cs1-shape.svg',kind:'image',isCover:true}]}});
  if(config.method==='post'&&['/verses/aesthetic/posts/create','/verses/aesthetic/posts/update'].includes(config.url)){
    window.fixtureCalls.push({url:config.url,meta:JSON.parse(config.data.get('meta')),files:config.data.getAll('media').map(file=>file.name)});
    if(window.fixtureDelay)await new Promise(resolve=>{window.fixtureRelease=resolve;});
    if(window.fixtureMode==='success')return answer({postId:997,review:{status:'in_review'}});
    throw new axios.AxiosError('Transport detail','ERR_BAD_RESPONSE',config,null,{status:window.fixtureStatus||400,data:{code:window.fixtureCode,reason:window.fixtureReason,error:'Provider detail must stay hidden'},config,headers:{}});
  }
  throw Error(`Unexpected fixture API: ${config.method} ${config.url}`);
};
function Fixture(){
  const[open,setOpen]=useState(true);window.fixtureSetOpen=setOpen;
  const[verse,setVerse]=useState(verseId);window.fixtureSetVerse=setVerse;
  const ctx={emitIntent:intent=>window.fixtureIntents.push(intent)};
  return <VerseContext.Provider value={ctx}><div className="rora-verse-runtime" data-archetype="aesthetic">{open?<PostCuration verseId={verse} data={{mode:postId?'edit':'create',postId}} behavior={{fetchEndpoint:'/verses/aesthetic/posts/get',createEndpoint:'/verses/aesthetic/posts/create',updateEndpoint:'/verses/aesthetic/posts/update'}}/>:<button onClick={()=>setOpen(true)}>Fixture reopen</button>}</div></VerseContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{user:{id:account}}}><Fixture/></AuthContext.Provider></BrowserRouter>);

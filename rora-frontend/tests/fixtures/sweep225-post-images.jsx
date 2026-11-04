/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import PhoneFocus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx';
import BasePhoneFocus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx?sweepPostBase';
import TabletFocus from '../../src/blocks/features/grunge/postFocusBlock.jsx';
import BaseTabletFocus from '../../src/blocks/features/grunge/postFocusBlock.jsx?sweepPostBase';
import ChatImageAttachment from '../../src/components/media/ChatImageAttachment.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop } from '../../src/platform/backStack.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/verse.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
if(!import.meta.env.DEV||location.hostname!=='127.0.0.1')throw Error('Local fixture only');
const params=new URLSearchParams(location.search),surface=params.get('surface')||'phone',baseline=params.has('base');
const f=window.imageFixture={reads:[],writes:[],exports:[],held:[],hold:false,allow:true,fail:false,unexpected:[],back:dismissNativeTop};
const src=new URL('./sweep225-showcase.svg',location.href).href;
const row={id:71,text:'Generated shapes',text_content:'Generated shapes',author:{id:9001,username:'fixture',displayName:'Fixture'},verse_subaccount_id:9001,isOwner:true,
 media:[{url:src,type:'image/png'},{url:src+'?second',type:'image/png'},{url:src+'?video',type:'video/mp4'}],contentFamily:'image_dominant',mediaType:'image',postType:'image',likeCount:3,commentCount:0};
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
 const {url,method}=config;f.reads.push({url,method});const answer=data=>({data,status:200,config,headers:{}});
 if(url.endsWith('/content-policy')){
  if(f.fail)throw {response:{status:403}};
  const data={verseId:81,allowImageSave:f.allow,revision:0,capabilities:{canManageContentPolicy:true}};
  return f.hold?new Promise(resolve=>f.held.push(()=>resolve(answer(data)))):answer(data);
 }
 if(method==='get'){
  if(url==='/verses/feed/item')return answer({post:row,related:[]});
  if(url.endsWith('/comments'))return answer({comments:[]});
  if(url.endsWith('/held-text'))return answer({items:[]});
  if(url.endsWith('/boards'))return answer({boards:[]});
  if(url.endsWith('/my-saves'))return answer({items:[],boardIds:[]});
 }else if(/\/feed\/(event|seed-event)$/.test(url)||url==='/rora/main/usage/heartbeat')return answer({ok:true});
 f.unexpected.push(`${method} ${url}`);throw Error('Unexpected fixture request');
};
function Fixture(){
 const [mounted,setMounted]=useState(true),[version,setVersion]=useState(0),[account,setAccount]=useState(900001),[verseId,setVerseId]=useState(81),[url,setUrl]=useState(src);
 f.unmount=()=>setMounted(false);f.remount=()=>setVersion(x=>x+1);f.account=id=>{nativeSessionBoundary.reset(id);setAccount(id);};f.verse=setVerseId;f.replace=()=>setUrl(src+'?replaced');
 const ctx={verseId,verseType:'aesthetics',verseName:'Fixture Verse',routeState:{},emitIntent:()=>{},setRouteState:()=>{},isAestheticTablet:surface==='tablet',
  userSubAccount:{id:9001,username:'fixture'},verseSettings:{},verseRuntime:{verseId,verseType:'aesthetics',subaccountId:9001,userId:account}};
 const Phone=baseline?BasePhoneFocus:PhoneFocus,Tablet=baseline?BaseTabletFocus:TabletFocus;
 document.body.classList.toggle('is-aesthetic-tablet-ui',surface==='tablet');
 return <AuthContext.Provider value={{user:{id:account}}}><VerseContext.Provider value={ctx}>
 <textarea aria-label="Preserved draft" defaultValue="Keep this draft" />
 {mounted&&<div key={version} className={surface==='phone'?'rora-verse-runtime is-phone':'rora-verse-runtime'} data-archetype="aesthetic">
 {surface==='phone'?<Phone postId={71} initialPost={row}/>:surface==='tablet'?<Tablet data={{post:row,related:[]}} behavior={{autoFetch:false}} ui={{}}/>:
 <ChatImageAttachment attachment={{url,type:params.get('type')||'image/png',name:'Shape.png'}} verseId={verseId} loadingOnError={false}/>}
 </div>}</VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture/></BrowserRouter>);

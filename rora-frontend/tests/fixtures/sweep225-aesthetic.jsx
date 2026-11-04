/* eslint-disable react-refresh/only-export-components -- Isolated actual-consumer fixture. */
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useLocation, useNavigate } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import Feed from '../../src/verses/aestheticPhone/AestheticPhoneFeed.jsx';
import Profile from '../../src/verses/aestheticPhone/AestheticPhoneProfile.jsx';
import Focus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx';
import Shell from '../../src/verses/aestheticPhone/AestheticPhoneShell.jsx';
import BaseFeed from '../../src/verses/aestheticPhone/AestheticPhoneFeed.jsx?sweepAestheticBase';
import BaseProfile from '../../src/verses/aestheticPhone/AestheticPhoneProfile.jsx?sweepAestheticBase';
import BaseFocus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx?sweepAestheticBase';
import BaseShell from '../../src/verses/aestheticPhone/AestheticPhoneShell.jsx?sweepAestheticBase';
import { sealAestheticBack } from '../../src/verses/aestheticPhone/aestheticBackBoundary.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop, nativeBackGoesBack } from '../../src/platform/backStack.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/verse.css';
if(!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const params = new URLSearchParams(location.search), surface = params.get('surface') || 'feed', baseline = params.has('base');
if(baseline) await import('../../src/verses/aestheticPhone/verse-aesthetic-phone.css?sweepAestheticBase');
else await import('../../src/verses/aestheticPhone/verse-aesthetic-phone.css');
const f=window.aestheticFixture={reads:[],events:[],intents:[],held:[],hold:false,fail:0,unexpected:[],back:dismissNativeTop,goesBack:nativeBackGoesBack,allowExit:false};
const src=new URL('./sweep225-showcase.svg',location.href).href;
const row={id:71,text:'Generated shapes',text_content:'Generated shapes',author:{id:9001,username:'fixture',displayName:'Fixture'},verse_subaccount_id:9001,
 media:[{url:src,type:'image/png'}],contentFamily:'image_dominant',mediaType:'image',postType:'image',likeCount:3,commentCount:0};
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
 const {url,method}=config, answer=data=>({data,status:200,config,headers:{}});
 if(method==='get'){
  f.reads.push({url,params:config.params});
  let data;
  if(url==='/verses/feed')data={items:[row],nextCursor:null};
  else if(url==='/verses/feed/item')data={post:row,related:[{...row,id:72},{...row,id:73}]};
  else if(url.endsWith('/posts'))data={posts:[row]};
  else if(/\/subacc\/\d+$/.test(url))data={user:{id:9001,username:'fixture',displayName:'Fixture',privacy:{canViewPrivateContent:!f.denied}},me:{id:9001}};
  else if(url.endsWith('/boards'))data={boards:[]};
  else if(url.endsWith('/saved') || url.endsWith('/held-text'))data={items:[]};
  else if(url.endsWith('/comments'))data={comments:[]};
  else if(url.endsWith('/my-saves'))data={items:[],boardIds:[]};
  else if(url.includes('/activity'))data={items:[],unreadCount:0};
  else if(url.endsWith('/settings'))data={};
  else if(url.endsWith('/content-policy'))data={verseId:81,allowImageSave:false,revision:0};
  else {f.unexpected.push(`${method} ${url}`);throw Error('Unexpected fixture read');}
  if(f.fail)throw {response:{status:f.fail,data:{error:'Fixture refresh failed'}}};
  return f.hold?new Promise(resolve=>f.held.push(()=>resolve(answer(data)))):answer(data);
 }
 if(/\/feed\/(event|seed-event)$/.test(url)||url==='/rora/main/usage/heartbeat') { f.events.push(url);return answer({ok:true}); }
 f.unexpected.push(`${method} ${url}`);throw Error('Fixture forbids mutation');
};
if(surface==='guard'||surface==='shell'){
 history.replaceState({idx:0},'', '/fixture-origin');
 history.pushState({idx:1,usr:{draft:'keep'}},'', '/verse/aesthetics/feed');
}
function Fixture(){
 const navigate=useNavigate(),location=useLocation();
 const [mounted,setMounted]=useState(true),[account,setAccount]=useState(900001),[routeState,setRouteState]=useState({});
 f.unmount=()=>setMounted(false);f.account=id=>{nativeSessionBoundary.reset(id);setAccount(id);};
 f.navigate=path=>navigate(path); f.exit=()=>{f.allowExit=true;navigate('/fixture-exit',{replace:true});};
 useEffect(()=>{
  f.guardEffect={baseline,mounted,path:location.pathname};
  if(baseline || !mounted || !['guard','shell'].includes(surface) || !location.pathname.startsWith('/verse/'))return;
  f.guardAttached=true;
  return sealAestheticBack(window,{basePath:'/verse/aesthetics',allowExit:()=>f.allowExit});
 },[mounted,location.key,location.pathname]);
 const ctx={verseId:81,verseType:'aesthetics',verseName:'Aesthetic',routeState,setRouteState,emitIntent:x=>f.intents.push(x),
  userSubAccount:{id:9001,username:'fixture'},verseSettings:{},verseRuntime:{verseId:81,verseType:'aesthetics',subaccountId:9001,userId:account}};
 const Consumer=surface==='feed'?(baseline?BaseFeed:Feed):surface==='profile'?(baseline?BaseProfile:Profile):surface==='focus'?(baseline?BaseFocus:Focus):(baseline?BaseShell:Shell);
 return <AuthContext.Provider value={{user:{id:account}}}><VerseContext.Provider value={ctx}>
 <textarea aria-label="Preserved draft" defaultValue="Keep this draft" style={{position:'fixed',bottom:0,zIndex:1000}}/>
 <output data-role="fixture-location">{location.pathname}</output>
 {mounted && <div className="rora-verse-runtime is-phone" data-archetype="aesthetic" style={{height:760}}>
 {surface==='guard'?<p>Navigation boundary</p>:surface==='shell'?<Consumer verseName="aesthetics"/>:<main className="av-phone-content" style={{height:680,overflowY:'auto'}}>
 <Consumer postId={71} initialPost={row}/></main>}
 </div>}</VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture/></BrowserRouter>);

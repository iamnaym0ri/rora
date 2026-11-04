/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { MainContext } from '../../src/main/MainContext.jsx';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import JoinedVerseMediaTile from '../../src/main/feed/JoinedVerseMediaTile.jsx';
import BaseTile from '../../src/main/feed/JoinedVerseMediaTile.jsx?sweepMainBase';
import PostOpenView, { postOpenState } from '../../src/main/feed/PostOpenView.jsx';
import BaseOpen from '../../src/main/feed/PostOpenView.jsx?sweepMainBase';
import SavedContentFocusOverlay from '../../src/main/profileLibrary/SavedContentFocusOverlay.jsx';
import BaseSaved from '../../src/main/profileLibrary/SavedContentFocusOverlay.jsx?sweepMainBase';
import { ShowcaseWorkCard } from '../../src/main/components/renderers/RecipePacketCards.jsx';
import { GenericMediaCard } from '../../src/main/components/renderers/RendererFamilies.jsx';
import Legacy from '../../src/blocks/features/grunge/postFocusBlock.jsx';
import BaseLegacy from '../../src/blocks/features/grunge/postFocusBlock.jsx?sweepMainBase';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop } from '../../src/platform/backStack.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/verse.css';
if(!import.meta.env.DEV||location.hostname!=='127.0.0.1')throw Error('Local fixture only');
const params=new URLSearchParams(location.search),mode=params.get('mode')||'tile',baseline=params.has('base');
const src=new URL('./sweep225-showcase.svg',location.href).href;
const f=window.imageFixture={reads:[],writes:[],exports:[],events:[],hold:false,held:[],allow:true,unexpected:[],back:dismissNativeTop};
const packet={packetId:'image-71',packetType:'media',verse:{verseId:81,verseKey:'aesthetics',verseName:'Fixture'},content:{contentId:'71',contentType:'verse_post'},
 payload:{text:'Generated shapes',mediaPresentation:{contentKind:'slideshow',mediaItems:[{url:src,type:'image/png',width:800,height:600},{url:src+'?second',type:'image/png',width:800,height:600},{url:src+'?video',kind:'video',type:'video'}]},actions:[{key:'like',endpoint:'/rora/main/feed/posts/71/like'}],stats:{likeCount:3}},meta:{createdAt:'2026-11-04T00:00:00Z'}};
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
 const {url,method}=config;f.reads.push({url,method});const answer=data=>({data,status:200,config,headers:{}});
 if(url.endsWith('/content-policy')){const data={verseId:81,allowImageSave:f.allow,revision:0,capabilities:{canManageContentPolicy:false}};return f.hold?new Promise(resolve=>f.held.push(()=>resolve(answer(data)))):answer(data);}
 if(method==='get'){
  if(url==='/rora/main/verses/engagement')return answer({items:[]});
  if(url.endsWith('/comments')||url.endsWith('/interactions'))return answer({comments:[],interactions:[]});
  if(url.endsWith('/held-text')||url.endsWith('/my-saves'))return answer({items:[],boardIds:[]});
  if(url.endsWith('/boards'))return answer({boards:[]});
 }else if(/\/feed\/(event|seed-event)$/.test(url)||url==='/rora/main/usage/heartbeat'){f.events.push(url);return answer({ok:true});}
 else if(url.endsWith('/like')){f.writes.push(url);return answer({liked:true,likeCount:4});}
 f.unexpected.push(`${method} ${url}`);throw Error('Unexpected fixture request');
};
function Fixture(){
 const [mounted,setMounted]=useState(true),[value,setValue]=useState(packet);
 f.unmount=()=>setMounted(false);f.account=()=>nativeSessionBoundary.reset(900002);
 f.replace=()=>setValue(p=>({...p,packetId:'replacement'}));f.verse=()=>setValue(p=>({...p,verse:{...p.verse,verseId:82}}));
 f.remove=()=>setValue(p=>({...p,moderation:{moderationState:'removed'}}));
 const Tile=baseline?BaseTile:JoinedVerseMediaTile,Open=baseline?BaseOpen:PostOpenView,Saved=baseline?BaseSaved:SavedContentFocusOverlay,Focus=baseline?BaseLegacy:Legacy;
 const row={id:71,text:'Generated shapes',media:value.payload.mediaPresentation.mediaItems,author:{id:9001,username:'fixture'},likeCount:3,commentCount:0};
 const ctx={verseId:81,verseType:'aesthetics',verseName:'Fixture',routeState:{},emitIntent:()=>{},setRouteState:()=>{},isAestheticTablet:false,userSubAccount:{id:9001},verseSettings:{},verseRuntime:{verseId:81,subaccountId:9001,userId:900001}};
 return <AuthContext.Provider value={{user:{id:900001}}}><VerseContext.Provider value={ctx}><MainContext.Provider value={{user:{id:900001}}}>
 <textarea aria-label="Preserved draft" defaultValue="Keep this draft"/>
 <div className="main-shell-root" style={{height:'100dvh'}}>{mounted&&(mode==='tile'?<Tile packet={value} viewerUserId={900001} enableDoubleTapLike mobileMode onTogglePacketLike={()=>{f.writes.push('like');return {liked:true,likeCount:4};}}/>
 :mode==='open'?<Open state={postOpenState(value)} packet={value} onClose={()=>setMounted(false)}/>
 :mode==='saved'?<Saved packet={value} item={{id:1}} viewer={{id:900001}} onClose={()=>setMounted(false)}/>
 :mode==='recipe'?<ShowcaseWorkCard packet={value} expanded/>:mode==='generic'?<GenericMediaCard packet={value}/>:<Focus data={{post:row,related:[]}} behavior={{autoFetch:false}} ui={{}}/>)}</div>
 </MainContext.Provider></VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture/></BrowserRouter>);

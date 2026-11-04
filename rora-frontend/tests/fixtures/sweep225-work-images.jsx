import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import SwitchboardMessageList from '../../src/blocks/features/channel-hub/switchboard/SwitchboardMessageList.jsx';
import { resolveShowcaseLayoutRoot } from '../../src/blocks/features/showcase/presentation/showcaseLayoutRegistry.js';
import { SHOWCASE_LAYOUT } from '../../src/blocks/features/showcase/presentation/showcaseLayoutCatalog.js';
import ResourceImageViewer from '../../src/components/media/ResourceImageViewer.jsx';
import useResourceImageViewer from '../../src/components/media/useResourceImageViewer.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop } from '../../src/platform/backStack.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/main/main.css';
import '../../src/verse-showcase.css';
import '../../src/verse-showcase-promenade.css';
import '../../src/verse-showcase-cabinet.css';
import '../../src/verse-showcase-phone.css';
if(!import.meta.env.DEV || location.hostname!=='127.0.0.1') throw Error('Local fixture only');
const f=window.imageFixture={reads:[],exports:[],held:[],hold:false,fail:false,released:[],externalOpen:0,
  allow:true,capabilityMissing:false,mime:'image/png',back:dismissNativeTop};
const src=new URL('./sweep225-showcase.svg',location.href).href;
nativeSessionBoundary.reset(900001);
axios.get=async(url,config)=>{
  f.reads.push({url,params:config?.params});if(f.fail)throw {response:{status:403}};
  let data;
  if(url.includes('/content-policy'))data={verseId:81,allowImageSave:f.allow,revision:0,capabilities:{canManageContentPolicy:true}};
  else if(url.endsWith('/wall'))data={capabilities:f.capabilityMissing?{}:{allowImageSave:f.allow,canManageContentPolicy:false}};
  else if(url.endsWith('/access'))data={access:{url:src,mimeType:f.mime}};
  else throw Error('Unexpected read');
  return f.hold?new Promise(resolve=>f.held.push(()=>resolve({data}))):{data};
};
for(const method of ['post','patch','put','delete'])axios[method]=async()=>{throw Error('Fixture forbids writes');};
const work={id:'41',title:'Circle study',statement:'Benign shapes only',visibility:'public',image:{kind:'legacy_public',src,width:800,height:600}};
const attachment={attachmentId:'shape',name:'Shape.png',mediaClass:'image',mimeType:'image/png'};
const baseMessage={id:'message-1',author:{subaccountId:900002,displayName:'Fixture author'},safeText:'Generated shape',createdAt:'2026-11-03T12:00:00Z',attachments:[attachment],isOwn:true};
const noop=()=>{};
const previewState={shape:{status:'ready',objectUrl:src}};
const release=id=>f.released.push(id);
const messagesActions={attachmentContentUrl:()=>new URL('/verses/81/channel-hub/messages/message-1/attachments/shape/content',location.origin).href};
function Fixture(){
 const [account,setAccount]=useState(900001),[surface,setSurface]=useState('showcase'),[mounted,setMounted]=useState(true),[version,setVersion]=useState(0),[publicWall,setPublicWall]=useState(false),[workId,setWorkId]=useState('41'),[image,setImage]=useState(work.image),[layout,setLayout]=useState('HOME_RAIL'),[messages,setMessages]=useState([baseMessage]),[scope,setScope]=useState('work1');
 const resource=useResourceImageViewer(81,scope);
 f.openResource=()=>resource.open({id:'shape',title:'Reference image'});f.resourceScope=setScope;f.surface=setSurface;f.publicWall=setPublicWall;f.layout=setLayout;f.removeImage=()=>setImage({kind:'unavailable'});f.replaceWork=()=>setWorkId('42');f.unmount=()=>setMounted(false);f.remount=()=>setVersion(x=>x+1);
 f.account=id=>{nativeSessionBoundary.reset(id);setAccount(id);};f.removeMessage=()=>setMessages([]);f.failMessage=()=>setMessages([{...baseMessage,mediaView:{failed:true}}]);f.removeMessageContent=()=>setMessages([{...baseMessage,mediaView:{removed:true}}]);
 const Root=resolveShowcaseLayoutRoot(SHOWCASE_LAYOUT[layout]);
 const model={phone:true,verseId:publicWall?null:81,publicShowcaseSlug:publicWall?'shape-gallery':null,verseName:'Fixture gallery',wallTitle:'Shapes',materialsLabel:'Materials',section:'wall',workId,activeWork:{...work,id:workId,image},attachedResources:[],resources:[],works:[work],sortedWorks:[work],seriesFacets:[],stats:{works:1},setup:{visible:false},discussion:{available:false},goSection:noop,backToWall:noop};
 return <AuthContext.Provider value={{user:{id:account}}}><VerseContext.Provider value={{verseId:81}}><MemoryRouter>
  <header style={{position:'fixed',top:0,zIndex:99999999}}>Outside chrome</header>
  <label>Draft<textarea aria-label="Draft" defaultValue="preserve this draft" /></label>
  {mounted&&<div key={`${account}:${version}`}>
   {surface==='showcase'&&<main className="sw sw-phone" style={{transform:'translateZ(0)',contain:'paint','--verse-safe-top':'24px'}}><Root model={model}/></main>}
   {surface==='hub'&&<SwitchboardMessageList messages={messages} previewState={previewState} onOpenAttachment={()=>f.externalOpen++} onReleaseAttachmentPreview={release} messageActions={messagesActions}/>}
   {surface==='resource'&&<button type="button" onClick={f.openResource}>Open reference image</button>}
   {surface==='resource'&&resource.viewerProps&&<ResourceImageViewer {...resource.viewerProps}/>}
  </div>}
 </MemoryRouter></VerseContext.Provider></AuthContext.Provider>;
}
function App(){const [account,setAccount]=useState(900001);f.outerAccount=id=>{nativeSessionBoundary.reset(id);setAccount(id);};return <AuthContext.Provider value={{user:{id:account}}}><Fixture key={account}/></AuthContext.Provider>;}
createRoot(document.getElementById('root')).render(<App/>);

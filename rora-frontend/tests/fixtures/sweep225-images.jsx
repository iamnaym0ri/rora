import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import ImageViewer from '../../src/components/media/ImageViewer.jsx';
import CommandContentPolicy from '../../src/commands/pages/CommandContentPolicy.jsx';
import MessageRow from '../../src/components/threadActions/MessageRow.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { dismissNativeTop } from '../../src/platform/backStack.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/main/main.css';
if(!import.meta.env.DEV || location.hostname!=='127.0.0.1') throw Error('Local fixture only');
const f=window.imageFixture={reads:[],patches:[],exports:[],held:[],hold:false,fail:false,patchMode:'ok',
  policy:{verseId:81,allowImageSave:true,revision:0,capabilities:{canManageContentPolicy:true}}};
nativeSessionBoundary.reset(900001);
f.reset=()=>recoveryStore.removeAndFlush(900001,'command:verse:81:image-save-policy');
axios.get=async url=>{
  f.reads.push(url);if(!/^\/verses\/\d+\/content-policy$/.test(url)) throw Error('Unexpected read');
  if(f.fail) throw Error('fixture unavailable'); const data=structuredClone(f.policy);
  return f.hold?new Promise(resolve=>f.held.push(()=>resolve({data}))):{data};
};
axios.patch=async(url,body)=>{
  f.patches.push({url,body});if(f.patchMode==='conflict')throw {response:{status:409}};
  f.policy={...f.policy,allowImageSave:body.allowImageSave,revision:f.policy.revision+1};
  if(f.patchMode==='timeout')throw Error('lost ACK');return {data:structuredClone(f.policy)};
};
for(const method of ['post','put','delete'])axios[method]=async()=>{throw Error('Fixture forbids writes');};
const src=new URL('./sweep225-showcase.svg',import.meta.url).href;
function Fixture(){
 const [account,setAccount]=useState(900001),[open,setOpen]=useState(false),[target,setTarget]=useState(81),[page,setPage]=useState('image'),[mounted,setMounted]=useState(true),[version,setVersion]=useState(0);
 f.open=()=>setOpen(true);f.close=()=>setOpen(false);f.target=setTarget;f.page=setPage;f.unmount=()=>{setMounted(false);setOpen(false);};
 f.account=id=>{nativeSessionBoundary.reset(id);setAccount(id);setOpen(false);};f.remount=()=>setVersion(x=>x+1);f.pending=()=>recoveryStore.get(account,'command:verse:81:image-save-policy');f.back=dismissNativeTop;
 return <AuthContext.Provider value={{user:{id:account}}}><VerseContext.Provider value={{verseId:target}}>
   <main className="main-shell" style={{minHeight:'150vh',background:'#000',color:'#fff',padding:20}}>
    <header style={{position:'fixed',top:0,zIndex:99999999}}>App header</header>
    <h1>Fixture conversation</h1><label>Draft<textarea aria-label="Draft" defaultValue="preserve this draft" /></label>
    <button type="button" onClick={()=>setOpen(true)}>Open image</button>
    {mounted&&page==='owner'?<CommandContentPolicy key={`${account}:${version}`} verseId={81}/>:null}
    {mounted&&page==='menu'?<MessageRow key={`${account}:${version}`} selected selectable style={{position:'relative',minHeight:80}} imageSaveVerseId={target} attachments={[{url:src,type:'image/png',name:'shape.png'}]}>Image message</MessageRow>:null}
    {mounted&&open?<ImageViewer key={`${account}:${target}`} verseId={target} src={src} name="Generated shape" onClose={()=>setOpen(false)}/>:null}
   </main>
 </VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);

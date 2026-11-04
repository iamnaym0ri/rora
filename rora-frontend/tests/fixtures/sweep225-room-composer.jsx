import { useState } from 'react';
import { BrowserRouter } from 'react-router';
import { createRoot } from 'react-dom/client';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { AestheticPhoneChatDetail } from '../../src/verses/aestheticPhone/AestheticPhoneMessages.jsx';
import { AestheticPhoneChatDetail as BaseDetail } from '../../src/verses/aestheticPhone/AestheticPhoneMessages.jsx?roomBase';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
if(!import.meta.env.DEV || location.hostname!=='127.0.0.1')throw Error('Local fixture only');
const base=new URLSearchParams(location.search).has('base');
if(base)await import('../../src/verses/aestheticPhone/verse-aesthetic-phone.css?roomBase');
else await import('../../src/verses/aestheticPhone/verse-aesthetic-phone.css');
const Detail=base?BaseDetail:AestheticPhoneChatDetail;
const f=window.roomFixture={rows:[],fail:0,hold:false,held:[],calls:[],unexpected:[],store:recoveryStore};
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
 f.calls.push({url:config.url,method:config.method,params:config.params});
 const answer=data=>({data,status:200,headers:{},config});
 if(config.url==='/verses/chat/messages'&&config.method==='get'){
  const rows=structuredClone(f.rows),status=f.fail;
  if(f.hold)await new Promise(resolve=>f.held.push(resolve));
  if(status)throw Object.assign(Error('fixture refusal'),{response:{status}});
  return answer({messages:rows});
 }
 if(config.url==='/verses/chat/presence/heartbeat')return answer({ok:true});
 if(config.url.includes('held'))return answer({ok:true,items:[],nextCursor:null});
 f.unexpected.push(config.url);throw Error('Unexpected fixture HTTP '+config.url);
};
function Fixture(){
 const [visible,setVisible]=useState(true),[room,setRoom]=useState(2),[persona,setPersona]=useState(900003);
 f.mount=setVisible;f.room=setRoom;f.persona=setPersona;
 const runtime={userId:900001,subaccountId:persona,verseId:998,verseType:'aesthetics'};
 return <AuthContext.Provider value={{user:{id:900001}}}><VerseContext.Provider value={{verseRuntime:runtime,emitIntent(){}}}>
 <div className="rora-verse-runtime is-phone" data-archetype="aesthetic" style={{height:'100dvh'}}>
 <div className="av-phone-shell">{visible&&<Detail kind="room" verseType="aesthetics" verseId={998} room={{id:room,name:'fixture'}} runtime={runtime} onBack={()=>setVisible(false)} enableAttachments enableGroupManage={false}/>}</div>
 </div></VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture/></BrowserRouter>);

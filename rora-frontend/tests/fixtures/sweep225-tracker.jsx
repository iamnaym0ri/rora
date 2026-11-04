import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import { VerseContext } from '../../src/verseContext.js';
import Phone from '../../src/verses/aestheticPhone/AestheticPhoneTracker.jsx';
import Card from '../../src/blocks/features/aestheticTrackerCard.jsx';
import Overlay from '../../src/blocks/features/overlays/aestheticTrackerOverlay.jsx';
import Rail from '../../src/blocks/features/chatroomRailBlock.jsx';
import Discover from '../../src/blocks/features/discoverRooms.jsx';
import Empty from '../../src/blocks/features/channelEmptyStateBlock.jsx';
import ActionSheet from '../../src/blocks/features/actionSheetBlock.jsx';
import BasePhone from '../../src/verses/aestheticPhone/AestheticPhoneTracker.jsx?sweepTrackerBase';
import BaseCard from '../../src/blocks/features/aestheticTrackerCard.jsx?sweepTrackerBase';
import BaseOverlay from '../../src/blocks/features/overlays/aestheticTrackerOverlay.jsx?sweepTrackerBase';
import BaseRail from '../../src/blocks/features/chatroomRailBlock.jsx?sweepTrackerBase';
import { useAestheticTracker } from '../../src/verses/useAestheticTracker.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';

if(!import.meta.env.DEV || location.hostname!=='127.0.0.1')throw Error('Local fixture only');
const q=new URLSearchParams(location.search),surface=q.get('surface')||'phone',base=q.has('base');
if(base)await import('../../src/verses/aestheticPhone/verse-aesthetic-phone.css?sweepTrackerBase');
else await import('../../src/verses/aestheticPhone/verse-aesthetic-phone.css');
const f=window.trackerFixture={calls:[],intents:[],held:[],hold:false,fail:0,empty:false,stale:false,revision:7,source:'snapshot',patches:[],unexpected:[]};
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
 const {url,method}=config;
 if(url.includes('/aesthetic/tracker')){
 f.calls.push({url,method,params:config.params,body:config.data});
 const data={stale:f.stale,source:f.source,tracker:f.empty?null:{snapshot:{revision:f.revision,status:'ready',identity:{label:`Shapes ${f.revision}`},stats:{interactionCount:20},layers:{core:{status:'ready',identity:{label:`Shapes ${f.revision}`}}}},summary:{status:'ready'},details:{sections:{},sectionAvailability:{}}}};
 if(f.fail)throw {response:{status:f.fail,data:{error:'Fixture failure'}}};
 const result={data,status:200,config,headers:{}};
 return f.hold?new Promise(resolve=>f.held.push(()=>resolve(result))):result;
 }
 if(url.endsWith('/members'))return {data:{members:[]},status:200,config,headers:{}};
 f.unexpected.push({url,method});throw Error('Fixture forbids this request');
};
function Probe(){const state=useAestheticTracker({verseType:'aesthetics',verseId:81});f.load=state.load;return <pre data-probe>{JSON.stringify(state)}</pre>;}
function Both(){return <><Phone/><Card/></>;}
function Fixture(){
 const [mounted,setMounted]=useState(true),[account,setAccount]=useState(900001),[verseId,setVerse]=useState(81),[cap,setCap]=useState(false),[role,setRole]=useState('owner');
 const [sub,setSub]=useState({id:9001,versetype:'aesthetics',acc_settings:{}});
 f.account=id=>{setAccount(id);setSub({id:id+10,versetype:'aesthetics',acc_settings:{}});};f.verse=setVerse;f.cap=setCap;f.role=setRole;f.unmount=()=>setMounted(false);
 const context={emitIntent:x=>f.intents.push(x),verseId,verseName:'aesthetics',userSubAccount:sub,currentUserRole:role,ownerUserId:account,
 verseActor:{role},verseRuntime:{userId:account,subaccountId:sub.id,verseId,verseType:'aesthetics'},routeState:{},verseRooms:[{id:91,name:'Kept room',channels:[]}],
 rawPayload:{verse:{capabilities:{canCreateRooms:cap}}},recipeState:{capabilities:{canCreateRooms:cap}},verseSettings:{tracker:{autoRefresh:false}},
 refreshVerseRooms:async()=>[],patchUserSubAccount:updater=>setSub(current=>{const next=updater(current);f.patches.push(next);return next;})};
 const Component=surface==='phone'?(base?BasePhone:Phone):surface==='card'?(base?BaseCard:Card):surface==='overlay'?(base?BaseOverlay:Overlay):surface==='rail'?(base?BaseRail:Rail):surface==='discover'?Discover:surface==='empty'?Empty:surface==='sheet'?ActionSheet:surface==='both'?Both:Probe;
 return <><input aria-label="Preserved draft" defaultValue="keep this draft"/><VerseContext.Provider value={context}>{mounted&&<div className={surface==='phone'?'rora-verse-runtime is-phone':'rora-verse-runtime'} data-archetype="aesthetic"><Component onClose={()=>f.intents.push('close')} ui={{kind:'no_rooms'}} sheet="createChatroom"/></div>}</VerseContext.Provider><Toaster/></>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);

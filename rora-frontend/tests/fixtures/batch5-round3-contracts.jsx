import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import VersePreviewPage from '../../src/pages/VersePreviewPage.jsx';
import NativeVerseTitle from '../../src/main/feed/NativeVerseTitle.jsx';
import VerseDescription from '../../src/main/engagement/VerseDescription.jsx';
import MainInboxItem from '../../src/main/components/MainInboxItem.jsx';
import useMainInbox from '../../src/main/inbox/useMainInbox.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { MainSupportProvider } from '../../src/main/support/MainSupportContext.jsx';
import MainPostDeleteConfirm from '../../src/main/components/MainPostDeleteConfirm.jsx';
import GroupCreateModal from '../../src/main/messages/components/GroupCreateModal.jsx';
import ReportUserModal from '../../src/main/moderation/ReportUserModal.jsx';
import BlockUserModal from '../../src/main/moderation/BlockUserModal.jsx';
import SharedPostDeepLinkPrompt from '../../src/main/messages/components/SharedPostDeepLinkPrompt.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/main/moderation/moderation.css';

const params = new URLSearchParams(location.search);
const state = params.get('state') || 'requestable';
const inbox = params.has('inbox'), legacy = params.has('legacy');
const identity = {name: 'My-Library', description: 'The authoritative owner description.', descriptionState: 'present',
  fontClass: 'verse-font-reader', nativeFontFamily: 'Georgia, serif'};
const request = {id: legacy ? 81 : 'event:81', eventId:81, itemKind:'event', event_type:'verse_join_requested',
  status:'actionable', bucket:'requests', actor_id:998, actor_username:'requester', actor_display_name:'Requester',
  actor:{userId:998,username:'requester',displayName:'Requester'}, identityState:'visible',
  message:'@requester asked to join My-Library.', verse_identity:identity, action_payload:{verseId:999,verseName:'My-Library'},
  created_at:'2026-10-20T00:00:00Z'};
const accepted = {...request, id:legacy ? 82 : 'event:82',eventId:82,event_type:'verse_join_accepted',bucket:'social',
  status:'unread',actor_id:null,actor_username:null,actor_display_name:null,actor:null,identityState:'verse',
  message:'My-Library invitation request accepted',nav_target:{route:'verse_preview',verseId:999,verseSlug:'my-library'}};
window.fixture = {state, development:params.has('development'), mode:'success', calls:[], events:[request,accepted], identity,
  profiles:[], opened:[], readError:false, held:null, release:null};
nativeSessionBoundary.reset(999);
const response = () => ({joinState:window.fixture.state, inDevelopment:window.fixture.development,
  firstGeneration:window.fixture.state === 'locked', request:window.fixture.state === 'requested' ? {id:1,status:'pending'} : null});
const failure = code => ({response:{status:code.includes('in_progress') || code.includes('superseded') ? 409 : 503,data:{code}}});
axios.get = async (url, config) => {
  const f = window.fixture;
  f.calls.push({method:'get',url,params:config?.params});
  if (url.endsWith('/join-request')) {
    if (params.has('status-down')) throw failure('status_unavailable');
    if (f.readError) throw failure('status_unavailable');
    if (f.held === 'read') { f.held=null; const data=response(); await new Promise(resolve=>{f.release=resolve;}); return {data}; }
    return {data:response()};
  }
  if (url.startsWith('/verses/preview/') && params.has('catalog')) return {data:{
    access:'catalog',verse:{verse_id:999,slug:'my-library',name:identity.name,template_key:'reader',visibility:'invite_only',status:'active',is_predefined:false},
    identity,showcase:{title:identity.name,description:identity.description,stats:[]},
    author:{kind:'anonymous',displayName:'Night Owl',tappable:false},
    viewer:{authenticated:true,isMember:false,cta:'invite_required',joinState:state,inDevelopment:f.development}}};
  if (url.startsWith('/verses/preview/')) return {data:{verse:{verse_id:999,slug:'my-library',name:'Stale-Builder-Name',recipe_key:'reader'},
    viewer:{authenticated:true,cta:state === 'member' ? 'enter' : state === 'joinable' ? 'join' : 'invite_required'},
    showcase:{description:'Stale preview description'},product:{defaultSurface:'home'},stats:{}}};
  if (url.endsWith('/engagement')) return {data:{items:String(config.params.ids).split(',').map(verseId=>({verseId,identity:f.identity,viewer:{isMember:state==='member'},stats:{}}))}};
  if (url.includes('/inbox/v2') && legacy) throw {response:{status:404}};
  if (url.endsWith('/unread-count')) return {data:legacy ? {count:2} : {version:2,account:999,count:2,activity:2,messages:0}};
  if (url.endsWith('/inbox') || url.endsWith('/inbox/v2')) return {data:{version:2,account:999,events:f.events,counts:{activity:2,count:2},
    hasMore:false,snapshotToken:'fixture-token'}};
  return {data:{}};
};
axios.post = async (url, body) => {
  const f=window.fixture; f.calls.push({method:'post',url,body});
  if (f.held === 'write') { f.held=null; await new Promise(resolve=>{f.release=resolve;}); }
  if (url.endsWith('/join-request')) {
    if (f.mode === 'uncertain-committed') {f.state='requested';throw failure('unknown');}
    if (f.mode !== 'success') throw failure(f.mode);
    f.state='requested'; return {data:response()};
  }
  if (url.endsWith('/inbox/action')) {
    if (f.mode !== 'success') throw failure(f.mode);
    f.events=f.events.filter(event=>event.event_type !== 'verse_join_requested');
    return {data:{resolved:true,action:body.action,membershipCreated:body.action === 'approve'}};
  }
  if (url.startsWith('/verses/enter/') || url === '/rora/main/verses/join') return {data:{joined:true}};
  throw new Error(`Unimplemented fixture write ${url}`);
};
axios.delete = async url => {
  const f=window.fixture; f.calls.push({method:'delete',url});
  if (f.mode !== 'success') throw failure(f.mode);
  f.state='requestable';return {data:{cancelled:true}};
};
function Inbox() {
  const model=useMainInbox({open:true,userId:999});
  return <div>{model.events.map(event=><MainInboxItem key={event.id} event={event} pending={!!model.pendingById[event.id]}
    onAction={(row,action)=>model.actOnEvent(row.id,action)} onOpenActor={row=>window.fixture.profiles.push(row)}
    onOpen={row=>window.fixture.opened.push(row)} />)}</div>;
}
function Destination() {return <div id="destination">{useLocation().pathname}</div>;}
function Overlays() {
  const [open,setOpen]=useState(true), close=()=>setOpen(false);
  if (!open) return <div id="closed">Closed</div>;
  switch(params.get('overlay')) {
    case 'delete': return <MainPostDeleteConfirm open postId={999} onCancel={close}/>;
    case 'group': return <GroupCreateModal open onClose={close}/>;
    case 'report': return <ReportUserModal subject={{subjectId:999,subjectType:'user',displayName:'Fixture'}} onClose={close}/>;
    case 'block': return <BlockUserModal target={{id:998,name:'Fixture'}} onClose={close}/>;
    default: return <SharedPostDeepLinkPrompt open verseType="reader" isMember onClose={close}/>;
  }
}
createRoot(document.getElementById('root')).render(<AuthContext.Provider value={{user:{id:999}}}>
  <MainContext.Provider value={{user:{id:999}}}><MemoryRouter initialEntries={['/main/my-library/preview']}>
    <MainSupportProvider activeSection="verses" versePreview><div className="main-shell-root is-phone" style={{minHeight:'100dvh',background:'#000',color:'#fff','--mobile-overlay-z':2147483000}}>
      {params.has('overlay') ? <Overlays/> : inbox ? <Inbox/> : <Routes><Route path="/main/:verseName/preview" element={<VersePreviewPage embeddedShell/>}/><Route path="*" element={<Destination/>}/></Routes>}
      <div id="identity-fixture"><NativeVerseTitle packet={{verse:{verseId:1000,verseName:'Old-Name',recipeKey:'reader'}}}>Old name</NativeVerseTitle>
        <VerseDescription verse={{verseId:1000,description:'Old description'}} /></div>
    </div><AppNoticeHost/></MainSupportProvider>
  </MemoryRouter></MainContext.Provider></AuthContext.Provider>);

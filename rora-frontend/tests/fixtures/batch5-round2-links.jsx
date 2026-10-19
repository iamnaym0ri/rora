import ContentLinkHandoff from '../../src/platform/ContentLinkHandoff.jsx';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import ProfileSection from '../../src/main/sections/ProfileSection.jsx';
import ShareLandingPage from '../../src/pages/ShareLandingPage.jsx';
import SharedVersePostHost from '../../src/main/components/SharedVersePostDialog.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { createNativeLinkOwner } from '../../src/platform/nativeLinkOwner.js';
import { dispatchProductDestination } from '../../src/platform/linkDelivery.js';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';

const siteOrigin = 'https://rorasocial.com', noop = () => {};
const user = {id:999, username:'viewer', name:'Fixture Viewer'};
nativeSessionBoundary.reset(999);
window.calls = []; window.readyEvents=[]; window.mode='success'; window.profileDelay=0; window.postsDelay=0;
const owner = createNativeLinkOwner({siteOrigin});
owner.start({addListener:async()=>({}),getLaunchUrl:async()=>({})});
window.links = owner;
const svg='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="maroon"/></svg>');
axios.get = async (url, config) => {
  window.calls.push({url, params:config?.params});
  if (url.startsWith('/api/share/resolve/')) {
    if (window.mode==='share-error') throw {response:{status:503,data:{code:'unavailable'}}};
    const parts=url.split('/');
    return {data:{share:parts[4]==='verse' ? {type:'verse',destination:{inAppPath:'/main/fixture-verse/preview'}} : parts[4]==='post' ? {type:'post',id:parts[5],creator:{username:'fixture'}} : {type:'profile',user:{username:'fixture'}}}};
  }
  if (url.includes('/profile/resolve/')) {
    if (window.mode==='profile-error') throw {response:{status:503,data:{error:'Fixture refused'}}};
    const name=url.split('/').at(-1);
    return {data:{userId:880, canonicalUsername:name==='old-name'?'fixture':name,isPrivate:false}};
  }
  if (url === '/rora/main/profile/880') {
    if (window.profileDelay) await new Promise(resolve=>setTimeout(resolve,window.profileDelay));
    return {data:{core:{userId:880,username:'fixture',name:'Fixture Profile',profileVisibility:'public'},banner:{},viewerRelation:'outsider',friends:{friends:[],totalCount:0},publicCounts:{},subaccounts:[],
      content:{contentModel:'profile_verse_library_v1',items:[{id:42,verseId:42,displayName:'Verse 42 is NOT Main post 42',name:'Verse 42 is NOT Main post 42',slug:'fixture-verse',audience:'public',publicationStatus:'published',stats:{}}],hasMore:true,nextCursor:'verse-library-only'}, savedContent:{items:[],hasMore:false},activity:{}}};
  }
  if (url === '/rora/main/profile/880/posts') {
    if (window.postsDelay) await new Promise(resolve=>setTimeout(resolve,window.postsDelay));
    if (['denied','posts-error','not-found'].includes(window.mode)) throw {response:{status:window.mode==='denied'?403:window.mode==='not-found'?404:503,data:{error:'Fixture refused'}}};
    const paged=window.mode==='paged' && !config?.params?.before;
    const more=window.mode==='loop' || paged;
    const missing=['missing','loop','paged'].includes(window.mode) && (!config?.params?.before || window.mode!=='paged');
    const row={id:42,postType:'post',author:{userId:880,username:'fixture',displayName:'Fixture Profile'},caption:'Exact typed Main post 42',textContent:null,media:[{url:svg,kind:'image'}],createdAt:'2026-10-17T00:00:00Z',cursor:'2026-10-17T00:00:00Z|42',counters:{likeCount:7,commentCount:0},publication:{status:window.mode==='held'?'in_review':'published',canDelete:false},unavailable:window.mode==='held',contentPolicy:{allowLikes:true,allowComments:true},likedByMe:false};
    return {data:{profileUserId:880,isOwnProfile:false,items:paged||missing?[]:[row],restricted:window.mode==='restricted',hasMore:more,nextCursor:more?'2026-10-18T00:00:00Z|100':null}};
  }
  if (url.endsWith('/packet')) return {data:{access:'locked'}};
  if (url.endsWith('/friends')) return {data:{friends:[]}};
  return {data:{}};
};
axios.post=axios.put=axios.patch=axios.delete=()=>{throw Error('No mutations in link fixture');};
function Controller() {
  const navigate=useNavigate(), location=useLocation(), snapshot=useSyncExternalStore(owner.subscribe,owner.getSnapshot);
  useEffect(()=>{window.fixtureNavigate=navigate;},[navigate]);
  useEffect(()=>{const ready=event=>{window.readyEvents.push(event.detail);owner.ready(event.detail,'999');};window.addEventListener('rora:share-destination-ready',ready);return()=>window.removeEventListener('rora:share-destination-ready',ready);},[]);
  useEffect(()=>{
    const p=snapshot.pending;
    if(!p||p.error||location.state?.nativeLinkToken===p.token)return;
    owner.bind(p.token,'999');
    void dispatchProductDestination(p.path,{siteOrigin,navigate:(path,opts)=>navigate(path,{...opts,replace:true}),state:{nativeLinkToken:p.token,nativeShareType:p.type,nativeShareId:p.id}});
  },[snapshot.pending,navigate,location.state]);
  return <><ContentLinkHandoff/><output id="route">{location.pathname+location.search}</output>{snapshot.pending?<div id="pending" data-error={snapshot.pending.error||''} className="native-launch-hold">{snapshot.pending.error||'Opening shared item'}</div>:null}
    <Routes><Route path="/s/:type/:id" element={<ShareLandingPage/>}/><Route path="/profile/:username" element={<ProfileSection/>}/><Route path="/main/feed" element={<SharedVersePostHost/>}/><Route path="/register" element={<button id="fixture-sign-in" onClick={()=>{window.fixtureSignIn(); navigate(new URLSearchParams(location.search).get("next"));}}>Fixture authentication complete</button>}/><Route path="*" element={<p>Fixture home</p>}/></Routes></>;
}
function Fixture() {
  const [profileTargetUserId,setProfileTargetUserId]=useState(null);
  const [signedIn,setSignedIn]=useState(false); window.fixtureSignIn=()=>setSignedIn(true);
  return <BrowserRouter><AuthContext.Provider value={{user:signedIn?user:null,loading:false,refreshUser:async()=>user}}><MainContext.Provider value={{user,profileTargetUserId,setProfileTargetUserId,setProfileShellBackground:noop,setVerseSettingsOpen:noop,openProfileByUsername:noop,openProfileForUser:noop,openOwnProfile:noop,returnFromProfile:noop,pushInboxFocusIntent:noop,clearInboxFocusIntent:noop}}><UserModerationProvider><main className="main-shell-root is-phone"><Controller/></main></UserModerationProvider></MainContext.Provider></AuthContext.Provider></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);

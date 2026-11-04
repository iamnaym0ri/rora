/* eslint-disable react-refresh/only-export-components -- Local actual-Profile fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import CurrentProfile from '../../src/main/sections/ProfileSection.jsx';
import BaseProfile from '../../src/main/sections/ProfileSection.jsx?sweepMainBase';
const ProfileSection = new URLSearchParams(location.search).has('base') ? BaseProfile : CurrentProfile;
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const user = { id: 900001, username: 'fixture-owner', name: 'Fixture Owner' };
nativeSessionBoundary.reset(user.id);
localStorage.removeItem('rora.main.profile.likes.900001');
const art = color => new URL('./sweep225-showcase.svg?color='+color.slice(1),location.href).href;
const totals = (id='42', extra={}) => ({postId:id,likeCount:12,commentCount:8,shareCount:5,measuredAt:'2026-11-04T01:00:00Z',...extra});
const post = { id:42, postType:'post', text:'Generated geometry fixture', media:[art('#594578'),art('#37734b')], likeCount:7, commentCount:3, createdAt:'2026-11-04T00:00:00Z' };
const tweet = { id:43,postType:'tweet',text:'Fixture tweet',likeCount:4,commentCount:2,createdAt:'2026-11-03T00:00:00Z' };
const row = {id:80,interaction_type:'comment',text:'Original fixture comment',user_id:user.id,username:user.username,created_at:'2026-11-04T00:00:00Z'};
const f = window.imageFixture = window.profileCountFixture = {exports:[],allow:true, reads:[],countQueries:[],writes:[],backgroundWrites:[],pending:[],holdActors:false,failActors:false,holdWrite:false,counts:totals(),actors:[row],ack:null,quiet:12,unexpected:[] };
const profile = id => ({core:{id,userId:id,username:id===user.id?user.username:'fixture-other',name:id===user.id?user.name:'Other Fixture',profileVisibility:'public'},viewerRelation:id===user.id?'self':'outsider',banner:{},content:{items:[post,tweet],hasMore:false,totalCount:2},savedContent:{items:[{id:10,contentId:'999',contentType:'post',savedAt:post.createdAt,mediaSnapshot:{packet:{content:{contentType:'post',contentId:'999'},payload:{text:'Saved Main fixture',mediaPresentation:{mediaItems:[{url:art('#375477')}]},actions:[{endpoint:'/rora/main/feed/posts/42/like'}],stats:{likeCount:7,commentCount:3}}}}},{id:11,contentId:'888',contentType:'reader_work',savedAt:post.createdAt,mediaSnapshot:{url:art('#775437')}}],hasMore:false},friends:{items:[]},publicCounts:{contentCount:2}});
axios.defaults.baseURL=location.origin;
axios.defaults.adapter=async config=>{
 const answer=data=>({data,status:200,config,headers:{}}),url=config.url;
 if(config.method==='get'){
  f.reads.push(url);
  if(url.endsWith('/content-policy')) return answer({verseId:81,allowImageSave:f.allow,revision:0,capabilities:{canManageContentPolicy:false}});
  if (/^\/rora\/main\/profile\/\d+\/posts$/.test(url)) { const id=Number(url.split('/').at(-2));return answer({profileUserId:id,isOwnProfile:id===user.id,items:[{...post,author:{userId:id},caption:post.text,counters:{likeCount:7,commentCount:3},publication:{status:'published'}}],hasMore:false}); }
  if(/^\/rora\/main\/profile\/\d+$/.test(url))return answer(profile(Number(url.split('/').pop())));
  if(url.startsWith('/rora/main/connectors') || /^\/rora\/main\/profile\/\d+\/activity$/.test(url)) return answer({items:[],connections:[],providers:[]});
  if(url==='/rora/main/inbox')return answer({threads:[]});
  if(url==='/rora/main/previousFrndReq')return answer({requests:[]});
  if(url==='/rora/main/friends')return answer({friends:[]});
  if(url==='/rora/main/verses/engagement')return answer({items:[]});
  if(url==='/rora/main/verses/metadata')return answer({metadata:{}});
  if(url==='/rora/main/settings/blocks')return answer({blocks:[]});
  if(url==='/rora/main/held-text')return answer({ok:true,items:[],nextCursor:null});
  if(url==='/rora/main/content/counts'){f.countQueries.push(config.params.postIds);return answer({items:config.params.postIds.split(',').map(id=>({postId:id,counts:f.quiet===null?null:totals(id,{likeCount:f.quiet,commentCount:f.quiet})}))});}
  if(url.endsWith('/interactions')){
   if(f.failActors)throw Error('Fixture 503');
   const result=answer({interactions:structuredClone(f.actors)});
   return f.holdActors?new Promise(resolve=>f.pending.push(()=>resolve(result))):result;
  }
  if(url.endsWith('/likes'))return answer({likes:[]});
  if(/^\/rora\/main\/content\/\d+$/.test(url))return answer({...post,contentPolicy:{allowLikes:true,allowComments:true},author:{userId:user.id}});
 }else{
  if(url==='/rora/main/usage/heartbeat'){f.backgroundWrites.push(url);return answer({ok:true});}
  f.writes.push({method:config.method,url});
  const finish=()=>answer(f.ack || {payload:{liked:true,like_count:null},counts:f.counts});
  if(/\/like$|\/interaction$|\/interactions\/\d+$/.test(url))return f.holdWrite?new Promise(resolve=>{f.finishWrite=()=>resolve(finish());}):finish();
 }
 f.unexpected.push(`${config.method} ${url}`);throw Error(`Unexpected fixture request ${config.method} ${url}`);
};
const noop=()=>{};
function Fixture(){
 const [mounted,setMounted]=useState(true),[target,setTarget]=useState(user.id);
 f.unmount=()=>setMounted(false);f.target=id=>setTarget(id);f.account=()=>nativeSessionBoundary.reset(900002);f.retire=()=>{nativeSessionBoundary.reset(null);setMounted(false);};
 return <MemoryRouter initialEntries={[new URLSearchParams(location.search).has('legacy') ? '/app/profile' : '/app/profile?post=42']}><AuthContext.Provider value={{user,legalStatus:{acceptedAll:true}}}><MainContext.Provider value={{user,profileTargetUserId:target,setProfileTargetUserId:setTarget,setProfileShellBackground:noop,setVerseSettingsOpen:noop,openProfileForUser:noop,openProfileByUsername:noop,openOwnProfile:noop,clearInboxFocusIntent:noop}}><UserModerationProvider><div className={`main-shell-root${innerWidth<600?' is-phone':''}`} style={{height:'100dvh',overflow:'auto'}}>{mounted&&<ProfileSection/>}</div><AppNoticeHost/></UserModerationProvider></MainContext.Provider></AuthContext.Provider></MemoryRouter>;
}
document.documentElement.dataset.roraTheme='dark';
createRoot(document.getElementById('root')).render(<Fixture/>);

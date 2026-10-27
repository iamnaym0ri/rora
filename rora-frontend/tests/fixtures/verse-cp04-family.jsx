import React, {useState,useRef,useEffect,useCallback} from 'react';
import {App} from '@capacitor/app';
import {dismissNativeTop,nativeBackGoesBack} from '../../src/platform/backStack.js';
import {useSwipeBack} from '../../src/main/mobile/swipeGestures.js';
import useKeyboardInset from '../../src/main/mobile/useKeyboardInset.js';
import useVerseFieldReveal from '../../src/platform/useVerseFieldReveal.js';
import {createRoot} from 'react-dom/client';
import {AuthContext} from '../../src/authContext.js';
import {VerseContext} from '../../src/verseContext.js';
import {nativeSessionBoundary} from '../../src/platform/sessionBoundary.js';
import {recoveryReady,recoveryStore} from '../../src/platform/browserRecovery.js';
import {CommandPageGuard,useCommandPageBack} from '../../src/commands/pages/commandPageGuard.js';
import {resolveVerseActor} from '../../src/commands/verseAuthority.js';
import {getVerseCommands} from '../../src/commands/commandRegistry.js';
import {adaptGovernanceControls} from '../../src/commands/governanceDeclaration.js';
import Members from '../../src/blocks/features/commandPanelMembersSection.jsx';
import Reports from '../../src/commands/pages/ModerationReportsPage.jsx';
import Access from '../../src/commands/pages/ChannelAccessPage.jsx';
import {CommandPanelRecipeControlsSection as Controls} from '../../src/blocks/features/commandPanelOperationalSections.jsx';
import axios from '../../src/axios.jsx';
import people from '../../../shared/contracts/verseCommandPanel/v1/fixtures/members.list.operator.json';
import roleProjection from '../../../shared/contracts/verseCommandPanel/v1/fixtures/roles.removed.confirmed.json';
import roleConflict from '../../../shared/contracts/verseCommandPanel/v1/fixtures/roles.refused.revision-conflict.json';
import reportProjection from '../../../shared/contracts/verseCommandPanel/v1/fixtures/reports.list.owner.json';
import invites from '../../../shared/contracts/verseCommandPanel/v1/fixtures/invites.list.owner.json';
import manifests from './verse-cp04-manifests.json';
import stored from '../../../shared/contracts/verseCommandPanel/v1/fixtures/cp04.manifest-capabilities.json';
import './verse-cp02-prototype.css';
// Dev-only synthetic persistence. All requests intercepted; CSP forbids external network.
const q=new URLSearchParams(location.search), recipe=q.get('recipe')||'reader',tier=q.get('tier')||'owner',variant=q.get('variant')||'normal',account=999071;
const data={members:structuredClone(people.body.members),roles:[...roleProjection.body.roles,{id:'helper',label:'Helper',capabilities:['verse.members.view','verse.members.moderate'],holderCount:1}],reports:structuredClone(reportProjection.body.reports),events:[],invites:structuredClone(invites.body.invites)};
data.rolesRevision='1111111111111111';
if(variant==='history-pages')data.events=Array.from({length:3},(_,i)=>({id:100+i,created_at:'2026-10-25T12:00:00Z',metadata:{note:`Recorded fixture note ${i+1}`,target_subaccount_id:data.members[2].subaccount_id}}));
if(variant==='long')data.members[2].display_name='Alexandria Montgomery-Winterbourne · community editor and archivist';
if(variant==='empty'){data.members=[];data.reports=[];data.roles=[];data.invites=[];}
if(variant==='dense')data.members=Array.from({length:60},(_,i)=>({...data.members[i%6],id:i+100,subaccount_id:i+500,display_name:'Member '+i}));
const proof=window.__CP04_FIXTURE__={data,requests:[],operations:()=>recoveryStore.entries(account,'command:')};
axios.defaults.adapter=async config=>{
 const body=typeof config.data==='string'?JSON.parse(config.data):config.data,url=config.url,method=config.method;
 const request={url,method,body,params:config.params};proof.requests.push(request);
 const ok=data=>{request.response=structuredClone(data);return {status:200,data:structuredClone(data),config};},fail=(status,data)=>{request.refusal={status,data};throw Object.assign(new Error('Synthetic refusal'),{response:{status,data}});};
 if(!url.startsWith('/verses/71/'))throw new Error('Blocked nonfixture route');
 if(variant==='denied')fail(403,{reason:'not_authorized'});
 if(variant==='unavailable')fail(503,{code:'NOT_AVAILABLE',available:false});
 if(method==='get'){
  if(url.endsWith('/members'))return ok({members:data.members,owner_user_id:7});
  if(url.endsWith('/roles'))return ok({...roleProjection.body,roles:data.roles,rolesRevision:data.rolesRevision,grantableCapabilities:roleProjection.body.grantableCapabilities.map(c=>({...c,recipeApplicable:c.key==='verse.chat.write'?recipe==='channel_hub':c.recipeApplicable}))});
  if(url.endsWith('/audit/events')){const rows=data.events.filter(e=>e.metadata.target_subaccount_id===Number(config.params.subaccount_id)),start=Number(config.params.cursor)||0,limit=variant==='history-pages'?2:50;return ok({available:true,events:rows.slice(start,start+limit),complete:start+limit>=rows.length,nextCursor:start+limit<rows.length?String(start+limit):null,filter:{subaccountId:Number(config.params.subaccount_id)}});}
  if(url.endsWith('/moderation/reports')){const rows=data.reports.filter(r=>!config.params.status||r.status===config.params.status),start=Number(config.params.cursor)||0,limit=variant==='report-pages'?1:50;return ok({available:true,reports:rows.slice(start,start+limit),nextCursor:start+limit<rows.length?String(start+limit):null});}
  if(/\/moderation\/reports\/\d+$/.test(url))return ok({available:true,report:data.reports.find(r=>String(r.id)===url.split('/').at(-1))});
  if(url.endsWith('/invites'))return ok({invites:data.invites});
 }
 if(method==='put'&&url.endsWith('/roles')){
  if(body.expectedRolesRevision!==undefined&&!/^[a-f0-9]{16}$/.test(body.expectedRolesRevision))fail(400,{code:'ROLES_REVISION_INVALID'});
  if(variant==='revision-conflict'&&data.rolesRevision==='1111111111111111'){data.roles=structuredClone(roleConflict.body.roles);data.rolesRevision=roleConflict.body.rolesRevision;fail(roleConflict.status,structuredClone(roleConflict.body));}
  if(body.expectedRolesRevision!==undefined&&body.expectedRolesRevision!==data.rolesRevision)fail(roleConflict.status,{...roleConflict.body,roles:data.roles,rolesRevision:data.rolesRevision});
  if(variant==='role-refused')fail(400,{error:'Invalid custom roles',rejectedRoles:['over_limit','unknown_capability','owner_exclusive_capability'].map(reason=>({id:body.roles[0].id,reason}))});
  if(variant==='role-duplicate')fail(400,{error:'Invalid custom roles',rejectedRoles:[{id:body.roles[0].id,reason:'duplicate_id'}]});
  if(variant==='role-in-use'){data.roles.push({id:'new_volunteers',label:'New volunteers',capabilities:['verse.members.view'],holderCount:3});fail(409,{code:'ROLE_IN_USE',roles:[{id:'new_volunteers',label:'New volunteers',holderCount:3}]});}
  data.roles=body.roles.map(r=>({...r,holderCount:1}));data.rolesRevision=roleProjection.body.rolesRevision;if(variant==='unknown')throw new Error('Lost reply');return ok({...roleProjection.body,roles:data.roles,outcome:{state:'completed'}});
 }
 if(method==='post'&&/\/members\/\d+\/(moderate|notes)$/.test(url)){
  const m=data.members.find(m=>String(m.subaccount_id)===url.split('/').at(-2));
  if(body.action==='set_role'&&variant==='assignment-unknown'){
    data.roles=data.roles.filter(role=>role.id!==body.targetRole);
    fail(400,{reason:'unknown_role',message:'This role is no longer available.'});
  }
  if(body.action==='set_role'){m.role=['mod','member'].includes(body.targetRole)?body.targetRole:'member';m.custom_role=['mod','member'].includes(body.targetRole)?null:body.targetRole;}
  if(body.action==='mute')m.restriction={mutedUntil:new Date(Date.now()+60000*body.durationMinutes).toISOString()};
  if(body.action==='unmute')m.restriction=null;
  if(body.action==='ban')m.status='banned';if(body.action==='unban')m.status='active';if(body.action==='kick')m.status='left';
  data.events.unshift({id:data.events.length+1,created_at:new Date().toISOString(),metadata:{...body,target_subaccount_id:m.subaccount_id}});
  if(variant==='unknown')throw new Error('Lost reply');return ok({ok:true,membership:m,auditEventId:data.events.length});
 }
 if(method==='patch'&&/\/moderation\/reports\/\d+$/.test(url)){
  const r=data.reports.find(r=>String(r.id)===url.split('/').at(-1));
  if(tier==='reviewOnly')fail(403,{reason:'not_authorized',code:'MODERATION_RESOLVE_REQUIRED'});
  if(body.status){r.status=body.status;r.resolution_note=body.resolution_note||null;r.resolved_by=account;}
  if(variant==='unknown')throw new Error('Lost reply');return ok({report:{...r,target_summary:null},resourceModeration:body.resolution_action?{ok:true,changed:true}:null});
 }
 if(method==='post'&&url.endsWith('/invites')){data.invites.unshift({id:1002,token_tail:'ABCDEF',status:'active',revocable:true,use_count:0});return ok({id:1002,token_tail:'ABCDEF',invite_url:'https://fixture.invalid/join/TEST',inbox_emitted:false});}
 if(method==='delete'&&url.includes('/invites/id/')){Object.assign(data.invites.find(r=>String(r.id)===url.split('/').at(-1)),{status:'revoked',revocable:false});return ok({revoked:true});}
 throw new Error('Unhandled fixture route');
};
function Fixture(){
 const [page,setPage]=useState(q.get('page')||'members'),[focus,setFocus]=useState(null),guard=useRef(null);
 useCommandPageBack(page==='invites'&&Boolean(focus),()=>setFocus(null));
 const viewport=useRef(null),{keyboardOpen}=useKeyboardInset({targetRef:viewport});
 useVerseFieldReveal(viewport,true);
 const swipePage=useCallback(()=>nativeBackGoesBack()?viewport.current:null,[]);
 useSwipeBack({enabled:true,element:swipePage,onBack:dismissNativeTop,stays:()=>true});
 useEffect(()=>{const listener=App.addListener('backButton',()=>dismissNativeTop());return()=>{void listener.then(handle=>handle.remove());};},[]);
 const customRoles=tier==='reviewOnly'?[{id:'reviewer',label:'Reviewer',capabilities:['verse.members.view','verse.moderation.review']}]:data.roles;
 const membership=tier==='visitor'?null:{role:tier==='mod'?'mod':'member',status:'active',metadata:tier==='reviewOnly'?{custom_role:'reviewer'}:{}};
 const ownerUserId=tier==='owner'?account:7;
 const actor=resolveVerseActor({viewerUserId:account,ownerUserId,membership,customRoles});
 const manifest=structuredClone(manifests[recipe]);
 if(q.get('stored')==='old'&&recipe!=='channel_hub')Object.assign(manifest.runtime.commandPanel.capabilities,stored.recipes[recipe].existing);
 const caps=manifest.runtime.commandPanel.capabilities,commands=getVerseCommands({manifest,verseId:71,viewerUserId:account,ownerUserId,membership,customRoles});
 const go=p=>{if(guard.current?.())return;setPage(p);setFocus(null);};
 return <AuthContext.Provider value={{user:{id:account}}}><VerseContext.Provider value={{verseId:71,userId:account,verseRuntime:{userId:account},verseActor:actor,currentUserRole:actor.role,ownerUserId,userSubAccount:{user_id:account},rawPayload:{verse:{owner_user_id:ownerUserId,governance:{roles:customRoles}}},verseManifest:manifest,recipeState:{},routeState:{},verseRooms:[],refreshRecipeState:async()=>({access_requests:[],channel_grants_available:false,channel_grants_complete:false}),emitIntent:async intent=>{proof.requests.push({intent:intent.type,payload:intent.payload});}}}><CommandPageGuard.Provider value={guard}>
 <div className="cp-review-controls"><details><summary>CP-04 isolated fixture</summary>{['members','reports','invites','access'].map(p=><button key={p} onClick={()=>go(p)}>{p}</button>)}
 {Object.entries({Reader:'',Hub:'recipe=channel_hub',Showcase:'recipe=showcase_wall','Refused roles':'variant=role-refused','Conflict roles':'variant=role-in-use','Changed roles':'variant=revision-conflict','Unknown roles':'variant=unknown','Large text':'recipe=channel_hub&scale=200','Review only':'page=reports&tier=reviewOnly','Member view':'tier=member','Unavailable access':'page=access&recipe=channel_hub'}).map(([label,params])=><a key={label} style={{display:'inline-block',padding:12}} href={`?family=cp04&reset=1&${params}`}>{label}</a>)}
 </details></div>
 <main ref={viewport} className="cp-prototype" data-keyboard={keyboardOpen?'true':'false'} data-recipe={recipe==='channel_hub'?'hub':recipe==='showcase_wall'?'showcase':'reader'} style={{fontSize:q.get('scale')==='200'?'32px':'16px'}}>
 <header className="cp-prototype-shell"><button aria-label="Back" onClick={()=>{if(!guard.current?.())go('members');}}>‹</button><strong>Command Panel</strong><span aria-hidden="true">&gt;_</span></header>
 <div className="cp-prototype-body v-command-panel-body"><p className="cp-prototype-verse">Fixture community</p>
 {page==='members'&&<Members inviteAvailable={commands.some(c=>c.id==='comms:invite')} reportAvailable={caps.moderation===true} onOpenInvite={()=>{setPage('invites');setFocus('comms:invite');}}/>}
 {page==='reports'&&<Reports actor={actor} allowRestricted={recipe==='channel_hub'}/>}
 {page==='access'&&<Access ctx={{verseId:71,isOwner:actor.role==='owner'}}/>}
 {page==='invites'&&<Controls controls={adaptGovernanceControls(caps.operationalControls)} commands={commands} section="members" optionSources={caps.optionSources} phonePage focusCommandId={focus} onOpenControl={setFocus}/>}
 </div></main></CommandPageGuard.Provider></VerseContext.Provider></AuthContext.Provider>;
}
Promise.resolve().then(async()=>{await recoveryReady;nativeSessionBoundary.reset(account,{reason:'session_start'});if(!location.pathname.startsWith('/verse/'))history.replaceState(history.state,'',`/verse/71${location.search}`);if(q.get('reset')==='1')recoveryStore.clearAccount(account);createRoot(document.getElementById('root')).render(<Fixture/>);});

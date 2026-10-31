// Synthetic app-host transport. No production fetches; predecessor is deny-default.
import axios from 'axios';
import data from './verse-b6-device-data.json';
import compiled from './verse-cp0607-payloads.json';
const q=new URLSearchParams(location.search), variant=q.get('variant'), tier=q.get('tier')||'owner', prior=axios.defaults.adapter;
const files=import.meta.glob('../../../shared/contracts/verseCommandPanel/v1/fixtures/*.json',{eager:true,import:'default'});
const wire=name=>structuredClone(Object.entries(files).find(([p])=>p.endsWith('/'+name+'.json'))[1].body);
const proof=window.__CP09_FULL__={requests:[],data,tier};
const customRoles=[
  {id:'no_analytics',label:'Community helper',capabilities:['verse.members.view']},
  {id:'resource_manager',label:'Librarian',capabilities:['verse.resources.view','verse.resources.manage']},
  {id:'partial_moderation',label:'Report reviewer',capabilities:['verse.moderation.review']},
  {id:'revoked',label:'Revoked helper',capabilities:[]},
];
for(const v of data.variants){
  v.recipe=v.channelHub?'channel_hub':v.showcase?'showcase_wall':'reader';
  const manifest=compiled[v.recipe].manifest, entry=v.responses['/verses/enter/'+v.slug].data;
  if(v.showcase){
    // Real entry is the compiled runtime projection, without builder_config.
    // Keep a separate frozen column only for the real admin/config row response.
    v.frozenBuilderConfig=structuredClone(entry.verse.builder_config||{});
    delete entry.verse.builder_config;
  }
  // The inherited layout fixture omitted this canonical identity field.
  entry.subAcc.user_id=1001;
  if(tier!=='owner'){
    entry.verse.owner_user_id=1002;entry.subAcc.membership=tier==='visitor'?null:{role:tier==='mod'?'mod':'member',status:tier==='revoked'?'left':'active',metadata:customRoles.some(r=>r.id===tier)?{custom_role:tier}:{}};
    entry.verse.governance={roles:customRoles};
    const runtime=v.responses[`/verses/${v.id}/${v.showcase?'showcase':'reader'}/runtime`]?.data.runtime;
    if(runtime){runtime.viewer.role=tier==='mod'?'mod':'member';for(const key of Object.keys(runtime.capabilities||{}))if(/Manage|Publish|Moderate|Curat|Edit/.test(key))runtime.capabilities[key]=false;}
  }
  entry.manifest.runtime.commandPanel=structuredClone(manifest.runtime.commandPanel);
  if(entry.verse.manifest)entry.verse.manifest.runtime.commandPanel=structuredClone(manifest.runtime.commandPanel);
  const state=v.responses[`/verses/${v.id}/recipeState`]?.data;
  if(state){const steps=manifest.recipe.firstRunTasks.map((s,i)=>({...s,done:i<2?true:i===2?null:false,basis:'observed'}));Object.assign(state.recipe_state||state,{setup_progress:steps,setup_summary:{total:steps.length,done:2,unknown:1,remaining:steps.length-3,steps}});}
  if(q.get('layout')&&q.get('verse')===v.slug){
    const layoutKey=q.get('layout');v.layoutKey=layoutKey;
    if(state)(state.recipe_state||state).layoutKey=layoutKey;
    const runtime=v.responses[`/verses/${v.id}/${v.showcase?'showcase':'reader'}/runtime`]?.data.runtime;
    if(runtime)runtime.layoutKey=layoutKey;
  }
  v.fixtureMembers=wire('members.list.operator').members;
  v.fixtureRoles=[...wire('roles.removed.confirmed').roles,{id:'helper',label:'Helper',capabilities:['verse.members.view','verse.members.moderate'],holderCount:1}];
  v.fixtureReports=wire('reports.list.owner').reports;
  v.fixtureInvites=wire('invites.list.owner').invites;
  if(v.channelHub&&variant==='journey-proof'){
    const channel=v.responses[`/verses/${v.id}/rooms`].data.rooms[0].channels[0];
    if(tier==='member')for(const room of v.responses[`/verses/${v.id}/rooms`].data.rooms)for(const item of room.channels)item.write_policy='mod';
    v.fixtureAccess=[{...wire('access.request.created').request,id:799,verse_id:v.id,channel_id:channel.id,member:{subaccountId:9703,displayName:'Lamplighter'}}];
    v.fixtureGrants=[];
  }
  v.fixtureLinks=Object.fromEntries((v.responses[`/verses/${v.id}/resources`]?.data.resources||[]).map(r=>[r.id,[{id:'seed-'+r.id,scopeType:'verse',scopeId:null}]]));
}
axios.defaults.adapter=async c=>{
  const p=new URL(c.url,location.href).pathname, method=(c.method||'get').toLowerCase(), body=typeof c.data==='string'?JSON.parse(c.data):c.data;
  const request={path:p,method,body,params:c.params};proof.requests.push(request);
  const ok=data=>{request.response=structuredClone(data);return {status:200,data:structuredClone(data),headers:{},config:c};};
  const fail=(status,data)=>{throw Object.assign(new Error('Synthetic refusal'),{response:{status,data},config:c});};
  if(p==='/verses/discover'){
    const verses=data.variants.filter(v=>v.fixtureLeft).map(v=>({verse_id:v.id,slug:v.slug,name:v.name,display_name:v.name,recipe_key:v.recipe,is_predefined:false,catalog_section:'public',library_section:'public',join_mode:'public',library_shelves:['public'],visibility:'public'}));
    return ok({catalogVersion:1,verses,offset:Number(c.params?.offset||0),total:verses.length,nextOffset:null,libraryShelves:[{key:'public',title:'Public Verses'}]});
  }
  if(/\/rora\/main\/verses\/(hub|joined|joined-list)$/.test(p)){
    const result=await prior(c),left=data.variants.filter(v=>v.fixtureLeft);
    const listed=item=>!left.some(v=>[item.verseId,item.verse_id,item.id].map(String).includes(String(v.id)));
    for(const key of ['joined','subaccounts'])if(Array.isArray(result.data[key]))result.data[key]=result.data[key].filter(listed);
    result.data.directory=[...(result.data.directory||[]),...left.map(v=>({verseId:v.id,verse_id:v.id,slug:v.slug,verseType:v.slug,verseKey:v.slug,name:v.name,title:v.name,isMember:false,isOwner:false,visibility:'public',privacy:'public',canJoin:true,recipe_key:v.recipe}))];
    return result;
  }
  const v=data.variants.find(v=>p.startsWith(`/verses/${v.id}/`)||p===`/verses/preview/${v.slug}`||p===`/verses/enter/${v.id}`||p===`/verses/enter/${v.slug}`||p.startsWith(`/rora/main/verses/${v.id}/`)||(['/rora/main/verses/leave','/rora/main/verses/join'].includes(p)&&[v.slug,String(v.id)].includes(String(body?.verseType||body?.verseId))));
  if(!v)return prior(c);
  const base=`/verses/${v.id}`,runtime=v.responses[base+(v.showcase?'/showcase/runtime':'/reader/runtime')]?.data.runtime;
  if(p===`/verses/preview/${v.slug}`)return ok({access:'catalog',verse:{verse_id:v.id,slug:v.slug,name:v.name,recipe_key:v.recipe,visibility:'public',is_predefined:false,status:'active'},viewer:{authenticated:true,isMember:!v.fixtureLeft,joinState:v.fixtureLeft?'joinable':'member',cta:v.fixtureLeft?'join':'enter'},showcase:{description:'An isolated public gallery.',stats:[]},product:{defaultSurface:'feed',recipeKey:v.recipe}});
  if(p===`/rora/main/verses/${v.id}/join-request`)return ok({joinState:v.fixtureLeft?'joinable':'member',request:null,inDevelopment:false,firstGeneration:false});
  if(p.includes('/verses/enter/')&&v.fixtureLeft&&method==='post'){v.fixtureLeft=false;v.fixtureRejoined=true;}
  if(p.includes('/verses/enter/')&&(tier==='visitor'||tier==='revoked')&&!v.fixtureRejoined)fail(403,{code:'MEMBERSHIP_REQUIRED',message:'Join this Verse to enter.'});
  if(v.showcase&&p.includes('/verses/enter/'))return ok(v.responses['/verses/enter/'+v.slug].data);
  if(v.showcase&&p===base+'/showcase/runtime'&&method==='get')return ok(v.responses[p].data);
  if(p==='/rora/main/verses/leave'){
    v.fixtureLeft=true;v.fixturePersona=structuredClone(v.responses['/verses/enter/'+v.slug].data.subAcc);
    const deactivatedAt=new Date().toISOString(),canRejoinBefore=new Date(Date.now()+30*86400000).toISOString();
    return ok({...wire('lifecycle.leave.confirmed'),verseId:v.id,verseType:v.slug,deactivatedAt,canRejoinBefore,purgeAfter:canRejoinBefore});
  }
  if(p==='/rora/main/verses/join'){
    v.fixtureLeft=false;v.fixtureRejoined=true;
    return ok({ok:true,joined:true,restored:true,subAcc:v.fixturePersona||v.responses['/verses/enter/'+v.slug].data.subAcc});
  }
  if(p===base+'/members'&&method==='get')return ok({members:v.fixtureMembers,owner_user_id:tier==='owner'?1001:1002});
  if(p===base+'/roles'&&method==='get')return ok({...wire('roles.removed.confirmed'),roles:v.fixtureRoles});
  if(p===base+'/audit/events')return ok({available:true,events:[],complete:true,nextCursor:null});
  if(p===base+'/design/visuals'&&method==='get')return ok(wire('design.visuals.read.live'));
  if(p===base+'/services'&&method==='get')return ok(wire('services.list.showcase'));
  // CP09 scoped full-host resource editing: synthetic rows only, fresh reads
  // reflect this memory transport. This is not a database persistence proof.
  const resourceList=v.responses[base+'/resources']?.data;
  if(resourceList&&p===base+'/resources'){
    if(method==='get')return ok({...resourceList,resources:c.params?.scope_type?resourceList.resources.filter(r=>(v.fixtureLinks[r.id]||[]).some(link=>link.scopeType===c.params.scope_type)):resourceList.resources});
    if(method==='post'){
      const resource={...wire('resources.create.text.confirmed').resource,...body,id:'cp09-material',resourceType:body.resource_type,status:'active',managedBy:null};
      if(body.scope_type)v.fixtureLinks[resource.id]=[{id:'created-placement',scopeType:body.scope_type,scopeId:body.scope_id??null}];
      resourceList.resources.unshift(resource);return ok({ok:true,resource,changedScopes:[{scopeType:'verse',scopeId:null}]});
    }
  }
  const resourceMatch=p.match(/\/resources\/([^/]+)(?:\/(links|access))?$/);
  if(resourceList && resourceMatch){
    const resource=resourceList.resources.find(r=>r.id===resourceMatch[1]);
    if(!resource)fail(404,{error:'Resource not found'});
    if(resourceMatch[2]==='links'){
      if(method==='post')(v.fixtureLinks[resource.id]??=[]).push({id:'cp09-link',scopeType:body.scope_type,scopeId:body.scope_id??null});
      return ok({links:v.fixtureLinks[resource.id]||[],link:v.fixtureLinks[resource.id]?.at(-1),changedScopes:[{scopeType:'verse',scopeId:null}]});
    }
    if(resourceMatch[2]==='access'&&method==='get')return ok({url:resource.url});
    if(!resourceMatch[2]&&method==='patch'){Object.assign(resource,body);return ok({resource});}
    if(!resourceMatch[2]&&method==='get')return ok({resource});
  }
  const workBase=base+(v.showcase?'/showcase':'/reader'), works=v.responses[workBase+'/works']?.data.works;
  const workMatch=p.match(/\/(reader|showcase)\/works\/(\d+)(?:\/(feature))?$/);
  if(works&&workMatch){
    const work=works.find(w=>String(w.id)===workMatch[2]); if(!work)fail(404,{code:'NOT_FOUND'});
    if(method==='get'&&!workMatch[3])return ok({ok:true,work});
    if(method==='post'&&workMatch[3]==='feature'){
      const key=v.showcase?'showcase':'reader',demotedIds=[];
      if(v.showcase&&body.featured)for(const other of works)if(other!==work&&other[key].featured){other[key].featured=false;demotedIds.push(other.id);}
      work[key].featured=body.featured;work.updatedAt=new Date().toISOString();
      if(work.metadata?.reader)work.metadata.reader.featured=body.featured;
      if(v.showcase)runtime.summary.featuredWorkId=body.featured?work.id:null;
      return ok({ok:true,work,demotedIds});
    }
    if(method==='patch'&&v.showcase){Object.assign(work.showcase,body.changes.showcase);work.visibility=body.changes.visibility;work.updatedAt=new Date().toISOString();return ok({ok:true,work});}
  }
  if(works&&p===workBase+'/works'&&method==='get'){
    const rows=works.filter(w=>(!c.params?.series||w.showcase?.series===c.params.series)&&(!c.params?.featured||w[v.showcase?'showcase':'reader']?.featured));
    return ok({...v.responses[p].data,works:rows});
  }
  if(p.endsWith('/operational-telemetry')){
    const telemetry=wire('insights.'+(v.channelHub?'channel-hub':v.showcase?'showcase':'reader')).telemetry;
    if(v.fixtureAccess){
      const metricKey='platform.access_requests.pending';
      telemetry.rows=telemetry.rows.filter(row=>!(row.metricKey===metricKey&&row.bucket?.kind==='current'&&!row.sliced));
      telemetry.rows.push({metricKey,label:'Channel requests waiting',bucket:{kind:'current'},sliced:false,values:{value:{state:'ok',value:v.fixtureAccess.filter(r=>r.status==='pending').length}}});
    }
    if(c.params?.scope==='diagnostics')telemetry.health={version:1,current:[],history:[],summary:wire('health.summary.stale').summary};return ok({telemetry});
  }
  if(p.endsWith('/admin/audit'))return ok({audit:{available:true,entries:[{id:1,summary:'Updated the Verse description',activity:{kind:'authored',actor:{kind:'person',userId:1001},target:{type:'verse',id:v.id},at:'2026-10-26T12:00:00Z'}},{id:2,summary:'Recipe configuration checked',activity:{kind:'system',actor:{kind:'system'},at:'2026-10-26T12:00:00Z'}}]}});
  if(p.endsWith('/engagement-settings')){if(method==='patch')v.comments=body.commentsMembersOnly;return ok({commentsMembersOnly:!!v.comments});}
  if(p.endsWith('/admin/config')&&method==='patch'){
    const b=body.builder_config||{};
    if(b.reader)Object.assign(runtime.identity,{title:b.reader.displayName,description:b.reader.description});
    if(v.showcase&&b.tagline!==undefined){
      const entry=v.responses['/verses/enter/'+v.slug].data;
      entry.verse.manifest.builderSurface.tagline=b.tagline;
      entry.manifest.builderSurface.tagline=b.tagline;
      runtime.identity.statement=b.tagline||entry.verse.manifest.builderSurface.description;
      return ok({message:'Verse updated',verse:{verse_id:v.id,compiled_payload:entry.verse,builder_config:v.frozenBuilderConfig}});
    }
    return ok({ok:true,builder_config:b});
  }
  if(p.endsWith('/reader/notes')&&method==='put'){
    if(variant==='note-refused')fail(422,{code:'content_refused',details:{noteId:body.notes[1]?.id}});
    runtime.identity.notes=body.notes;return ok({notes:body.notes});
  }
  if(p.endsWith('/reader/curator/me')&&method==='patch'){
    if(variant==='curator-refused')fail(422,{code:'content_refused'});
    Object.assign(runtime.identity.curator,body);return ok({curator:runtime.identity.curator});
  }
  if(p.endsWith('/reader/curator/favourites')&&method==='put'){
    if(variant==='curator-refused')fail(503,{});
    runtime.identity.curator.favouriteWorkIds=body.workIds;return ok({favouriteWorkIds:body.workIds});
  }
  if(v.channelHub){
    const rooms=v.responses[base+'/rooms'].data.rooms;
    const requestChannel=p.match(/\/channels\/(\d+)\/accessRequests$/);
    if(v.fixtureAccess&&requestChannel&&method==='post'){
      if(tier!=='member')fail(403,{code:'FORBIDDEN'});
      const existing=v.fixtureAccess.find(r=>r.user_id===1001&&String(r.channel_id)===requestChannel[1]&&r.status==='pending');
      if(existing)fail(409,{code:'REQUEST_PENDING'});
      const item={...wire('access.request.created').request,id:800,verse_id:v.id,channel_id:Number(requestChannel[1]),user_id:1001,note:body.note};
      v.fixtureAccess.push(item);return ok({request:item});
    }
    if(p===base+'/channels/restricted'&&method==='get'){
      if(tier!=='owner')fail(403,{reason:'not_authorized'});
      return ok({available:true,channels:rooms.flatMap(r=>r.channels).filter(ch=>ch.read_policy!=='members'||ch.write_policy!=='members')});
    }
    if(v.fixtureAccess){
      if(p===base+'/recipeState'&&method==='get'){
        const state=structuredClone(v.responses[p].data),out=state.recipe_state||state;
        out.access_requests=tier==='owner'?v.fixtureAccess:[];
        if(tier==='owner')Object.assign(out,{channel_grants_available:true,channel_grants_complete:true,channel_grants:v.fixtureGrants.filter(g=>g.status==='active').map(grant=>{const g={...grant};delete g.status;return g;})});
        return ok(state);
      }
      const accessMatch=p.match(/\/accessRequests\/(\d+)$/),grantMatch=p.match(/\/channels\/(\d+)\/grants\/(\d+)$/);
      if(accessMatch&&method==='patch'){
        if(tier!=='owner')fail(403,{code:'ACCESS_OWNER_REQUIRED'});
        const item=v.fixtureAccess.find(r=>String(r.id)===accessMatch[1]);
        if(!item||item.status!=='pending')fail(409,{code:'ACCESS_REQUEST_UNAVAILABLE'});
        if(!['approved','denied'].includes(body.status))fail(400,{code:'INVALID_STATUS'});
        item.status=body.status;
        const grant=body.status==='approved'?{...wire('access.approve.confirmed').grant,channelId:item.channel_id,userId:item.user_id,accessRequestId:item.id,member:item.member}:null;
        if(grant)v.fixtureGrants.push(grant);
        return ok({request:item,grant});
      }
      if(grantMatch){
        if(tier!=='owner')fail(403,{code:'ACCESS_OWNER_REQUIRED'});
        const grant=v.fixtureGrants.find(g=>String(g.channelId)===grantMatch[1]&&String(g.userId)===grantMatch[2]);
        if(method==='get')return ok({state:grant?.status||'none',grant});
        if(method==='delete'){
          if(!grant||grant.status!=='active')fail(404,{code:'CHANNEL_GRANT_NOT_FOUND'});
          grant.status='revoked';return ok({revoked:true,grant});
        }
      }
    }
    const channel=p.match(/\/channels\/(\d+)$/),room=p.match(/\/rooms\/(\d+)$/);
    if(p===base+'/rooms'&&method==='get')return ok({rooms});
    if((channel||room)&&method==='patch'){const item=channel?rooms.flatMap(r=>r.channels).find(x=>String(x.id)===channel[1]):rooms.find(r=>String(r.id)===room[1]);if(!item)fail(404,{});Object.assign(item,body);return ok({[channel?'channel':'room']:item});}
    const createChannel=p.match(/\/rooms\/(\d+)\/channels$/);
    if(method==='post'&&createChannel){
      if(variant==='channel-refused')fail(400,{code:'CHANNEL_FIELD_INVALID',field:'kind',allowed:['text','announcements','rules','media'],error:'Invalid kind: expected one of text, announcements, rules, media'});
      const room=rooms.find(r=>String(r.id)===createChannel[1]);if(!room)fail(404,{});const item={id:9991,room_id:room.id,...body};room.channels.push(item);return ok({channel:item});
    }
    if(method==='post'&&p===base+'/rooms'){const item={id:9992,channels:[],...body};rooms.push(item);return ok({room:item});}
  }
  if(p===base+'/invites'){
    if(tier!=='owner')fail(403,{code:'FORBIDDEN'});
    if(method==='post'){const item={id:1002,token_tail:'ABCDEF',status:'active',revocable:true,use_count:0};v.fixtureInvites.unshift(item);return ok({...item,invite_url:'https://b6-reader-fixture.local/join/TEST',inbox_emitted:false});}
    return ok({invites:v.fixtureInvites});
  }
  if(p.startsWith(base+'/invites/id/')&&method==='delete'){const item=v.fixtureInvites.find(r=>String(r.id)===p.split('/').at(-1));if(!item)fail(404,{});Object.assign(item,{status:'revoked',revocable:false});return ok({revoked:true});}
  if(p.endsWith('/moderation/reports')){
    if(method==='get'){
      if(!['owner','mod','partial_moderation'].includes(tier))fail(403,{reason:'not_authorized'});
      return ok({available:true,reports:(v.fixtureReports||[]).filter(r=>!c.params?.status||r.status===c.params.status),nextCursor:null});
    }
    if(method==='post'){const kind=body.target_type==='user'?'member':body.target_type;
      const member=v.fixtureMembers.find(m=>String(m.id)===String(body.reported_user_id));
      const resource=v.responses[base+'/resources']?.data.resources.find(r=>String(r.id)===String(body.message_id));
      const target_summary=kind==='member'?member?{kind,displayName:member.display_name}:{kind,gone:true}:kind==='resource'?resource?{kind,title:resource.title}:{kind,gone:true}:{kind,name:v.name};
      const report={id:900001+v.fixtureReports.length,status:'open',...body,target_summary};(v.fixtureReports??=[]).push(report);return ok({available:true,report});}
  }
  const reportMatch=p.match(/\/moderation\/reports\/(\d+)$/);
  if(reportMatch){
    if(!['owner','mod','partial_moderation'].includes(tier))fail(403,{reason:'not_authorized'});
    const report=v.fixtureReports.find(r=>String(r.id)===reportMatch[1]);if(!report)fail(404,{code:'NOT_FOUND'});
    if(method==='patch'){
      if(!['owner','mod'].includes(tier))fail(403,{code:'MODERATION_RESOLVE_REQUIRED'});
      if(body.resolution_action)fail(400,{code:'FIXTURE_ACTION_UNSUPPORTED'});
      if(['resolved','dismissed'].includes(report.status))fail(409,{code:'REPORT_ALREADY_DECIDED',report});
      if(!['reviewing','resolved','dismissed','escalated'].includes(body.status))fail(400,{code:'INVALID_STATUS'});
      Object.assign(report,{status:body.status,resolution_note:body.resolution_note||null,resolved_by:1001,resolved_at:new Date().toISOString()});
      return ok({available:true,report:{...report,target_summary:null},resourceModeration:null});
    }
    return ok({available:true,report});
  }
  return prior(c);
};

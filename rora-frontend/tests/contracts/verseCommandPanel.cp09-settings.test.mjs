import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../../',import.meta.url),contracts=new URL('../shared/contracts/verseCommandPanel/v1/fixtures/',root);
const files=Object.fromEntries(readdirSync(contracts).filter(n=>n.endsWith('.json')).map(n=>['/'+n,JSON.parse(readFileSync(new URL(n,contracts)))]));
const wire=n=>structuredClone(files['/'+n+'.json']);
function fixture(family,query=''){
 const axios={defaults:{}},context={axios,files,structuredClone,URLSearchParams,FormData,File,location:new URL('https://b6-reader-fixture.local/?'+query),window:{addEventListener(){}},recoveryStore:{entries:()=>[]},people:wire('members.list.operator'),roleProjection:wire('roles.removed.confirmed'),roleConflict:wire('roles.refused.revision-conflict'),reportProjection:wire('reports.list.owner'),invites:wire('invites.list.owner')};
 let source=readFileSync(new URL('tests/fixtures/verse-'+family+'-family.jsx',root),'utf8').split(/function Fixture\(/)[0].replace(/^import .*\r?\n/gm,'').replace(/^const files = import.meta.glob.*\r?\n/gm,'');
 vm.runInNewContext(source,context);
 return {proof:context.window[family==='cp04'?'__CP04_FIXTURE__':'__CP05_FIXTURE__'],request:(url,method='get',body,params,key)=>axios.defaults.adapter({url:'/verses/71/'+url,method,data:body,params:params||{},headers:{get:()=>key}})};
}
test('history cursor has three distinct stored rows and a truthful end',async()=>{
 const {request,proof}=fixture('cp04','variant=history-pages'),id=proof.data.members[2].subaccount_id;
 const a=(await request('audit/events','get',null,{subaccount_id:id})).data;
 const b=(await request('audit/events','get',null,{subaccount_id:id,cursor:a.nextCursor})).data;
 assert.equal(a.events.length,2);assert.equal(a.complete,false);assert.equal(b.events.length,1);assert.equal(b.complete,true);assert.equal(new Set([...a.events,...b.events].map(e=>e.id)).size,3);
});
test('report pagination retains the previous page and status filters',async()=>{
 const {request}=fixture('cp04','variant=report-pages');
 const a=(await request('moderation/reports')).data,b=(await request('moderation/reports','get',null,{cursor:a.nextCursor})).data;
 assert.equal(a.reports.length,1);assert.ok(a.nextCursor);assert.notEqual(a.reports[0].id,b.reports[0].id);
});
test('member mutation cannot rewrite the earlier response evidence',async()=>{
 const {request}=fixture('cp04');const before=(await request('members')).data;
 await request('members/'+before.members[2].subaccount_id+'/moderate','post',{action:'ban'});
 assert.equal(before.members[2].status,'active');assert.equal((await request('members')).data.members[2].status,'banned');
});
test('role write readback contains stable ID and selected permission',async()=>{
 const {request}=fixture('cp04');const roles=(await request('roles')).data;
 const added={id:'sweep_readers',label:'Sweep readers',capabilities:['verse.members.view']};
 await request('roles','put',{expectedRolesRevision:roles.rolesRevision,roles:[...roles.roles,added]});
 assert.equal((await request('roles')).data.roles.at(-1).id,added.id);assert.ok(!roles.roles.some(r=>r.id===added.id));
});
test('resource filters/page two are independent response snapshots',async()=>{
 const {request}=fixture('cp05');const a=(await request('resources')).data,b=(await request('resources','get',null,{cursor:a.nextCursor})).data;
 assert.ok(b.resources.some(r=>r.id==='61'));assert.equal((await request('resources','get',null,{q:'buried search phrase'})).data.resources[0].id,'62');
 await request('resources/1','patch',{visibility:'public'});
 assert.equal(a.resources[0].visibility,'members');assert.equal((await request('resources','get',null,{visibility:'public'})).data.resources.length,1);
});
test('lost delete/restore remains fresh-readable without a resend',async()=>{
 for(const [variant,method,body,status] of [['unknown-delete','delete',{},'deleted'],['unknown-restore','patch',{status:'active'},'active']]){
  const {request,proof}=fixture('cp05','variant='+variant);await assert.rejects(request('resources/4',method,body));
  assert.equal((await request('resources/4')).data.resource.status,status);assert.equal(proof.requests.filter(r=>r.method!=='get').length,1);
 }
});
test('pack preview count, both import modes, shelf reads and deduplication agree',async()=>{
 for(const mode of ['default','library_only']){
  const {request}=fixture('cp05');const p=(await request('resource-packs/guide','get',null,{mode})).data;
  assert.equal(p.items.length,p.summary.resourceCount);
  assert.equal(p.pack.itemCount,2);assert.equal(p.mode,mode);
  const r=(await request('resource-packs/guide','post',{mode})).data;
  assert.equal(r.createdResources.length,2);assert.equal(r.createdLinks.length,mode==='default'?2:0);
  assert.equal((await request('resources','get',null,{q:'Imported reference'})).data.resources.length,2);
  assert.equal((await request('resources/pack-0/links')).data.links.length,mode==='default'?1:0);
  assert.equal((await request('resource-packs/guide','post',{mode})).data.alreadyImported,true);
 }
});
test('detaching an add-on removes its binding from the fresh attached list',async()=>{
 const {request}=fixture('cp05');
 const key=(await request('services')).data.services.available[0].serviceKey;
 await request(`services/${key}/attach`,'post',{});
 const before=(await request('services')).data;
 assert.equal(before.services.attached.length,1);
 await request(`services/${key}/detach`,'post',{});
 assert.equal((await request('services')).data.services.attached.length,0);
 assert.equal(before.services.attached.length,1);
});

test('synthetic uploads preserve requested type, filename, title and admission on fresh read',async()=>{
 for(const [type,mime,ext] of [['image','image/png','png'],['pdf','application/pdf','pdf'],['file','text/plain','txt']]){
  const {request}=fixture('cp05'),body=new FormData();body.set('file',new File(['synthetic'],`fixture.${ext}`,{type:mime}));body.set('resource_type',type);body.set('title',`Synthetic ${type}`);body.set('visibility','members');
  const created=(await request('resources','post',body)).data.resource;
  const fresh=(await request('resources/'+created.id)).data.resource;
  assert.equal(fresh.resourceType,type);assert.equal(fresh.title,`Synthetic ${type}`);assert.equal(fresh.storage.mimeType,mime);assert.equal(fresh.storage.originalFilename,`fixture.${ext}`);
  assert.equal((await request('resources')).data.pendingMine[0].admission.state,'queued');
 }
});

test('held admission replay preserves the stored file and projects the queued state on fresh list',async()=>{
 for(const variant of ['admission-failed','admission-state']){
  const {request,proof}=fixture('cp05','variant='+variant),body=new FormData();body.set('file',new File(['synthetic'],'fixture.png',{type:'image/png'}));body.set('resource_type','image');body.set('title','Synthetic held image');body.set('visibility','members');
  await assert.rejects(request('resources','post',body,null,'same-key'),e=>e.response.status===503);
  const held=(await request('resources/operations/same-key')).data.operation;
  assert.equal(held.admission.state,'not_queued');assert.equal(held.resource.title,'Synthetic held image');
  const replay=(await request('resources','post',body,null,'same-key')).data;
  assert.equal(replay.resource.id,held.resource.id);assert.equal(replay.pending,true);
  const fresh=(await request('resources')).data.pendingMine[0];assert.equal(fresh.id,held.resource.id);assert.equal(fresh.admission.state,'queued');assert.equal(fresh.storage.originalFilename,'fixture.png');
  assert.equal(proof.data.resources.filter(x=>x.id===held.resource.id).length,1);
 }
});

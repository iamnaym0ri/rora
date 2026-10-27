// Exercises the actual dev transport used on the phone. No network or database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import vm from 'node:vm';
import { resolveChannelAccess, withdrawChannelAccess } from '../../src/commands/pages/channelAccessOperations.js';
const root=new URL('../../',import.meta.url);
const contracts=new URL('../shared/contracts/verseCommandPanel/v1/fixtures/',root);
function fixture(tier='owner'){
  const data=JSON.parse(gunzipSync(readFileSync(new URL('tests/fixtures/verse-cp09-data.json.gz',root))));
  const files=Object.fromEntries(readdirSync(contracts).filter(n=>n.endsWith('.json')).map(n=>[n,JSON.parse(readFileSync(new URL(n,contracts)))]).map(([n,v])=>['/'+n,v]));
  const compiled=JSON.parse(readFileSync(new URL('tests/fixtures/verse-cp0607-payloads.json',root)));
  const axios={defaults:{adapter:async c=>{throw Error('Unhandled fixture route '+c.url);}}};
  const context={data,files,compiled,axios,structuredClone,URL,URLSearchParams,location:new URL('https://b6-reader-fixture.local/?variant=journey-proof&tier='+tier),window:{}};
  const source=readFileSync(new URL('tests/fixtures/verse-cp09-fullhost.js',root),'utf8').replace(/^import .*;\r?\n/gm,'').replace(/^const files=import.meta.glob.*;\r?\n/m,'');
  vm.runInNewContext(source,context);
  const request=(url,method='get',body,params)=>axios.defaults.adapter({url,method,data:body,params});
  const hub=data.variants.find(v=>v.slug==='foundry-switchboard'),reader=data.variants.find(v=>v.slug==='broadsheet-0');
  const api={patch:(p,b)=>request(p,'patch',b),delete:p=>request(p,'delete')};
  return {request,hub,reader,api,proof:context.window.__CP09_FULL__};
}
test('member request uses the actual channel endpoint and retains a pending request without a grant',async()=>{
 const {request,hub}=fixture('member'),channel=hub.responses[`/verses/${hub.id}/rooms`].data.rooms[0].channels[0];
 const path=`/verses/${hub.id}/channels/${channel.id}/accessRequests`;
 assert.equal(channel.write_policy,'mod');
 const r=(await request(path,'post',{note:'Fixture access request'})).data.request;
 assert.equal(r.status,'pending');assert.equal(r.note,'Fixture access request');assert.equal(hub.fixtureGrants.length,0);
 await assert.rejects(request(path,'post',{note:'Again'}),e=>e.response.status===409);
 assert.equal(hub.fixtureAccess.filter(x=>x.user_id===1001).length,1);
});
test('R4: feature, fresh featured query, unrelated work excluded and response snapshot stable',async()=>{
  const {request,reader}=fixture(),base=`/verses/${reader.id}/reader/works`;
  const all=(await request(base)).data.works,target=all.find(w=>!w.reader.featured),id=target.id;
  const before=(await request(base,'get',undefined,{featured:true})).data;
  await request(base+'/'+id+'/feature','post',{featured:true});
  const after=(await request(base,'get',undefined,{featured:true})).data;
  assert.ok(!before.works.some(w=>w.id===id));assert.ok(after.works.some(w=>w.id===id));
  assert.ok(after.works.every(w=>w.reader.featured));
});
test('H2: channel policy/name PATCH changes restricted fresh read; ordinary channel excluded',async()=>{
  const {request,hub}=fixture(),base=`/verses/${hub.id}`,rooms=(await request(base+'/rooms')).data.rooms;
  const ch=rooms.flatMap(r=>r.channels).find(ch=>ch.read_policy==='members'&&ch.write_policy==='members');assert.ok(ch);
  await request(`${base}/channels/${ch.id}`,'patch',{name:'CP09 restricted channel',read_policy:'mod'});
  const restricted=(await request(base+'/channels/restricted')).data.channels;
  assert.equal(restricted.find(x=>x.id===ch.id).name,'CP09 restricted channel');
  assert.equal(restricted.find(x=>x.id===ch.id).read_policy,'mod');
  assert.ok(restricted.every(x=>x.read_policy!=='members'||x.write_policy!=='members'));
});
test('H3: waiting metric, real client approval/withdraw receipts, fresh grants and preserved history',async()=>{
  const {request,hub,api}=fixture(),base=`/verses/${hub.id}`;
  const read=async()=>{const r=(await request(base+'/recipeState')).data;return r.recipe_state||r;};
  const count=async()=>(await request(base+'/operational-telemetry')).data.telemetry.rows.find(r=>r.metricKey==='platform.access_requests.pending'&&r.bucket.kind==='current'&&!r.sliced).values.value.value;
  const initial=await read(),pending=initial.access_requests[0];assert.equal(await count(),1);assert.equal(initial.channel_grants.length,0);
  assert.equal((await resolveChannelAccess(api,{verseId:hub.id,requestId:pending.id,status:'approved'})).ok,true);
  const approved=await read();assert.equal(approved.access_requests[0].status,'approved');assert.equal(approved.channel_grants.length,1);assert.equal(await count(),0);
  assert.equal((await withdrawChannelAccess(api,{verseId:hub.id,channelId:pending.channel_id,userId:pending.user_id})).ok,true);
  const withdrawn=await read();assert.equal(withdrawn.channel_grants.length,0);assert.equal(withdrawn.channel_grants_available,true);assert.equal(withdrawn.access_requests[0].status,'approved');
  assert.equal((await request(`${base}/channels/${pending.channel_id}/grants/${pending.user_id}`)).data.state,'revoked');
  assert.equal(initial.access_requests[0].status,'pending');
});
test('R5: moderator decision persists, open queue drops it, resolved queue/detail agree',async()=>{
  const {request,reader,proof}=fixture('mod'),base=`/verses/${reader.id}/moderation/reports`;
  assert.equal(proof.tier,'mod');
  const before=(await request(base,'get',undefined,{status:'open'})).data.reports,report=before[0];
  const result=await request(base+'/'+report.id,'patch',{status:'resolved',resolution_note:'Reviewed on fixture'});
  assert.equal(result.data.report.resolved_by,1001);assert.equal(result.data.report.target_summary,null);
  assert.ok(!(await request(base,'get',undefined,{status:'open'})).data.reports.some(r=>r.id===report.id));
  const fresh=(await request(base+'/'+report.id)).data.report;
  assert.equal(fresh.status,'resolved');assert.equal(fresh.resolution_note,'Reviewed on fixture');assert.ok(fresh.target_summary);
  assert.equal(before[0].status,'open');
});
for(const tier of ['member','partial_moderation'])test('fixture rejects report decision by '+tier+' without a mutation',async()=>{
  const {request,reader}=fixture(tier),before=JSON.stringify(reader.fixtureReports);
  await assert.rejects(request(`/verses/${reader.id}/moderation/reports/7`,'patch',{status:'resolved'}),e=>e.response.status===403);
  assert.equal(JSON.stringify(reader.fixtureReports),before);
});
test('fixture refuses moderator grant authority and does not expose owner list',async()=>{
  const {request,hub}=fixture('mod'),base=`/verses/${hub.id}`,before=JSON.stringify(hub.fixtureAccess);
  await assert.rejects(request(base+'/accessRequests/799','patch',{status:'approved'}),e=>e.response.status===403);
  await assert.rejects(request(base+'/channels/restricted'),e=>e.response.status===403);
  assert.equal(JSON.stringify(hub.fixtureAccess),before);assert.equal(hub.fixtureGrants.length,0);
});

test('full-host invite create/revoke are visible in fresh reads without rewriting the prior response',async()=>{
 const {request,reader}=fixture(),p=`/verses/${reader.id}/invites`;
 const before=(await request(p)).data.invites;
 const item=(await request(p,'post',{})).data;assert.equal(item.id,1002);
 assert.ok((await request(p)).data.invites.some(x=>x.id===1002&&x.status==='active'));
 await request(p+'/id/1002','delete');assert.equal((await request(p)).data.invites.find(x=>x.id===1002).status,'revoked');
 assert.ok(!before.some(x=>x.id===1002));
});

test('full-host reports retain their target summary through a fresh detail and list read',async()=>{
 const {request,reader}=fixture(),base=`/verses/${reader.id}/moderation/reports`;
 for(const body of [{target_type:'user',reported_user_id:9,reason:'other',details:'Synthetic member'},{target_type:'resource',message_id:'res-link',reason:'other',details:'Synthetic resource'}]){
  const report=(await request(base,'post',body)).data.report;
  const fresh=(await request(base+'/'+report.id)).data.report;assert.equal(fresh.target_summary.kind,body.target_type==='user'?'member':body.target_type);
  assert.ok(fresh.target_summary.title||fresh.target_summary.displayName);
  assert.equal((await request(base)).data.reports.find(r=>r.id===report.id).details,body.details);
 }
});

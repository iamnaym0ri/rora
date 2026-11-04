import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import express from 'express';
import { createServer } from 'node:http';
vi.mock('../shared/db.js',()=>({supabase:{}}));
import { createContentPolicyService, validateContentPolicy } from '../verseArch/contentPolicy/contentPolicyService.js';
import { contentPolicyCapabilities } from '../verseArch/contentPolicy/contentPolicyProjection.js';
import { createContentPolicyRouter } from '../verseArch/contentPolicy/contentPolicyRoutes.js';
import { logger } from '../shared/logger.js';
let world, calls, db, service, servers, log;
function makeDb(){
 return {from(table){const ops=[];const q={};for(const op of ['select','eq','in','is'])q[op]=(...args)=>{ops.push([op,...args]);return q;};
 const run=()=>{calls.push({table,ops});if(world.errors[table])return{data:null,error:new Error('synthetic dependency')};let rows=world[table]||[];
 for(const [op,k,v] of ops){if(op==='eq')rows=rows.filter(r=>String(r[k])===String(v));if(op==='in')rows=rows.filter(r=>v.includes(r[k]));if(op==='is')rows=rows.filter(r=>(r[k]??null)===v);}
 return{data:rows.map(r=>({...r})),error:null};};
 q.maybeSingle=async()=>{const r=run();return{...r,data:r.data?.[0]||null};};q.then=(a,b)=>Promise.resolve(run()).then(a,b);return q;},
 rpc:vi.fn(async(_name,args)=>{if(world.rpcError)return{error:new Error('synthetic rpc')};const v=world.verses.find(v=>v.verse_id===args.p_verse_id);
 if(world.rpcCode)return{data:{code:world.rpcCode}};
 if(v.content_policy_revision!==args.p_revision)return{data:{code:'content_policy_conflict'}};
 v.allow_image_save=args.p_allow;v.content_policy_revision++;return{data:{...v}};})};
}
beforeEach(()=>{world={errors:{},verses:[{verse_id:1,owner_user_id:10,status:'active',is_predefined:false,template_key:'aesthetic_club',allow_image_save:true,content_policy_revision:0}],verse_platform_containment:[],verse_memberships:[{id:1,verse_id:1,user_id:20,status:'active',role:'owner'}],verse_sub_accounts:[]};calls=[];db=makeDb();service=createContentPolicyService(db);servers=[];log=vi.spyOn(logger,'error').mockImplementation(()=>{});});
afterEach(async()=>{log.mockRestore();for(const s of servers){s.closeAllConnections();await new Promise(r=>s.close(r));}});
const read=(userId=20)=>service.read({verseId:1,userId});
const write=(userId=10,body={allowImageSave:false,expectedRevision:0})=>service.write({verseId:1,userId,body});
describe('W22 owner-authorized persisted content policy',()=>{
 it('owner/member reads have correct capabilities and return only allowed fields',async()=>{expect(await read()).toEqual({verseId:1,allowImageSave:true,revision:0,capabilities:{canManageContentPolicy:false}});expect((await read(10)).capabilities.canManageContentPolicy).toBe(true);});
 it('member with an owner role label still cannot write',async()=>{await expect(write(20)).rejects.toMatchObject({httpStatus:403,code:'NOT_VERSE_OWNER'});expect(db.rpc).not.toHaveBeenCalled();});
 it('owner false persists across service instances, reader sees it, stale revision cannot overwrite',async()=>{expect(await write()).toMatchObject({allowImageSave:false,revision:1});expect(await createContentPolicyService(db).read({verseId:1,userId:20})).toMatchObject({allowImageSave:false,revision:1});await expect(write(10,{allowImageSave:true,expectedRevision:0})).rejects.toMatchObject({httpStatus:409});expect(world.verses[0].allow_image_save).toBe(false);});
 it.each(['archived','discarded','removed','provisioning','dormant'])('%s Verse hides policy and refuses writes',async status=>{world.verses[0].status=status;await expect(read()).rejects.toMatchObject({httpStatus:404});await expect(write()).rejects.toMatchObject({httpStatus:404});expect(db.rpc).not.toHaveBeenCalled();});
 it('quarantined Verse hides policy even from owner',async()=>{world.verse_platform_containment=[{verse_id:1,state:'quarantined'}];await expect(read(10)).rejects.toMatchObject({httpStatus:404});await expect(write()).rejects.toMatchObject({httpStatus:404});});
 it('stranger, former member and cross-Verse membership cannot read',async()=>{await expect(read(99)).rejects.toMatchObject({httpStatus:404});world.verse_memberships[0].status='left';await expect(read()).rejects.toMatchObject({httpStatus:404});world.verse_memberships[0]={id:2,verse_id:2,user_id:20,status:'active'};await expect(read()).rejects.toMatchObject({httpStatus:404});});
 it('legacy predefined persona can read, but deactivated/foreign persona cannot',async()=>{world.verse_memberships=[];world.verses[0].is_predefined=true;world.verses[0].template_key='aesthetics';world.verse_sub_accounts=[{id:2,user_id:20,versetype:'aesthetics',verse_id:null}];expect((await read()).allowImageSave).toBe(true);world.verse_sub_accounts[0].deactivated_at='fixture';await expect(read()).rejects.toMatchObject({httpStatus:404});delete world.verse_sub_accounts[0].deactivated_at;world.verse_sub_accounts[0].verse_id=9;await expect(read()).rejects.toMatchObject({httpStatus:404});});
 it.each(['verses','verse_platform_containment','verse_memberships'])('%s failure cannot invent defaulttrue',async table=>{world.errors[table]=true;await expect(read()).rejects.toThrow('synthetic dependency');});
 it('missing schema value refuses GET; runtime capabilities stay false',async()=>{delete world.verses[0].allow_image_save;await expect(read()).rejects.toMatchObject({httpStatus:503});expect(contentPolicyCapabilities(world.verses[0],10)).toEqual({allowImageSave:false,canManageContentPolicy:false});});
 it.each([null,{},[],{allowImageSave:'false',expectedRevision:0},{allowImageSave:false,expectedRevision:'0'},{allowImageSave:false,expectedRevision:-1},{allowImageSave:false,expectedRevision:0,owner_user_id:20}])('invalid request %j cannot reach storage',async body=>{expect(()=>validateContentPolicy(body)).toThrow();await expect(write(10,body)).rejects.toMatchObject({httpStatus:400});expect(db.rpc).not.toHaveBeenCalled();});
 it('RPC ownership/lifecycle race outcomes propagate without retry',async()=>{for(const [code,status] of [['NOT_VERSE_OWNER',403],['verse_not_found',404],['content_policy_conflict',409]]){world.rpcCode=code;await expect(write()).rejects.toMatchObject({httpStatus:status,code});}expect(db.rpc).toHaveBeenCalledTimes(3);});
 it('runtime capability uses persisted false/true and actual owner only',()=>{for(const allow of [false,true]){world.verses[0].allow_image_save=allow;expect(contentPolicyCapabilities(world.verses[0],20)).toEqual({allowImageSave:allow,canManageContentPolicy:false});expect(contentPolicyCapabilities(world.verses[0],10)).toEqual({allowImageSave:allow,canManageContentPolicy:true});}});
});
async function http({allowed=true}={}){const app=express();app.use(express.json());app.use('/verses',createContentPolicyRouter({service,limit:async()=>({allowed}),auth:(req,_res,next)=>{req.user={id:Number(req.headers['x-fixture-user'])||null};next();}}));const s=createServer(app);await new Promise(r=>s.listen(0,'127.0.0.1',r));servers.push(s);return async(method='GET',user=20,body)=>{const res=await fetch(`http://127.0.0.1:${s.address().port}/verses/1/content-policy`,{method,headers:{'x-fixture-user':String(user),'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return{status:res.status,cache:res.headers.get('cache-control'),body:await res.json()};};}
describe('W22 actual HTTP route with isolated auth/DB',()=>{
 it('GET/PATCH preserve the contract and no-store; anonymous and nonowner denied',async()=>{const request=await http();expect(await request()).toMatchObject({status:200,cache:'private, no-store',body:{allowImageSave:true}});expect((await request('GET',0)).status).toBe(401);expect((await request('PATCH',20,{allowImageSave:false,expectedRevision:0})).status).toBe(403);expect((await request('PATCH',10,{allowImageSave:false,expectedRevision:0})).body).toMatchObject({allowImageSave:false,revision:1});});
 it('rate limit refuses without DB work',async()=>{const request=await http({allowed:false});expect((await request()).status).toBe(429);expect(calls).toHaveLength(0);});
 it('DB failure is503 without leaking internal error',async()=>{world.errors.verses=true;const request=await http();expect(await request()).toMatchObject({status:503,body:{code:'content_policy_unavailable'}});});
});

import express from 'express';
import request from 'supertest';
import { beforeEach, expect, test, vi } from 'vitest';
const h=vi.hoisted(()=>({rows:[],failInsert:false,uniqueConflict:false,policyFailure:false,allowed:true,postFailure:false,sub:null,post:{id:1943,user_id:28,verse_id:'195',verse_type:'self_verse',verse_subaccount_id:90}}));
vi.mock('../shared/db.js',()=>({supabase:{from(table){let filters=[],insert=null,range=null,head=false;
 const q={select(_cols,opts={}){head=!!opts.head;return q;},eq(k,v){filters.push(r=>String(r[k])===String(v));return q;},
 in(k,vs){filters.push(r=>vs.includes(r[k]));return q;},order(){return q;},range(a,b){range=[a,b];return q;},
 insert(row){insert=row;return q;},async single(){if(h.failInsert)return{error:new Error('fixture insert failure')};const row={id:`report-${h.rows.length+1}`,status:'open',...insert};h.rows.push(row);if(h.uniqueConflict)return{error:Object.assign(new Error('fixture duplicate'),{code:'23505'})};return{data:row,error:null};},
 async maybeSingle(){return{data:table==='rora_posts'? (h.post&&filters.every(f=>f(h.post))?h.post:null):table==='verse_sub_accounts'?h.sub:null,error:table==='rora_posts'&&h.postFailure?new Error('fixture read failure'):null};},
 then(resolve){let rows=table==='content_reports'?h.rows.filter(r=>filters.every(f=>f(r))):[];const count=rows.length;if(range)rows=rows.slice(range[0],range[1]+1);return Promise.resolve({data:head?null:rows,count,error:null}).then(resolve);}};return q;}}}));
vi.mock('../middlewares/requireAuth.js',()=>({default:(req,res,next)=>req.session?.user?.id?next():res.status(401).json({error:'Unauthorized'})}));
vi.mock('../shared/rateLimit.js',()=>({rateLimitKeyed:async()=>({allowed:h.allowed})}));
vi.mock('../moderationArch/moderation/policyService.js',()=>({getActivePolicyId:async()=>{if(h.policyFailure)throw new Error('fixture policy outage');return null;},getAutoQuarantineThresholds:async()=>({reportCount:5}),getAutoFlagThresholds:async()=>({reportCount:2})}));
vi.mock('../moderationArch/shared/audit.js',()=>({recordUserEvent:async()=>{},recordSystemEvent:async()=>{}}));
import router from '../moderationArch/moderationController.js';
import { listReports } from '../moderationArch/moderation/repository.js';
const app=express();app.use(express.json());app.use((req,_res,next)=>{req.session={user:{id:30}};next();});app.use(router);
const body={subject_type:'post',subject_id:'1943',origin_architecture:'verse',verse_type:'self_verse',reason_code:'spam'};
beforeEach(()=>{h.rows=[];h.failInsert=false;h.uniqueConflict=false;h.policyFailure=false;h.allowed=true;h.postFailure=false;h.sub=null;h.post={id:1943,user_id:28,verse_id:'195',verse_type:'self_verse',verse_subaccount_id:90};});
test('post report goes through HTTP validation, real service/repository insertion, and the admin queue reader',async()=>{
 const response=await request(app).post('/report').send(body);expect(response.status).toBe(201);
 const queue=await listReports({status:'open',subjectType:'post'});expect(queue.total).toBe(1);
 expect(queue.reports[0]).toMatchObject({reporter_user_id:30,subject_type:'post',subject_id:'1943',origin_architecture:'verse'});
 expect(response.body.reportId).toBe(queue.reports[0].id);
 expect((await request(app).post('/report').send(body)).status).toBe(409);expect(h.rows).toHaveLength(1);
});
test('insert failure never returns success; invalid reason and rate limit do not insert',async()=>{
 h.failInsert=true;expect((await request(app).post('/report').send(body)).status).toBe(500);expect(h.rows).toHaveLength(0);
 h.failInsert=false;expect((await request(app).post('/report').send({...body,reason_code:'invented'})).status).toBe(400);
 h.allowed=false;expect((await request(app).post('/report').send(body)).status).toBe(429);expect(h.rows).toHaveLength(0);
});
test('a stored report remains acknowledged when subsequent automation is unavailable',async()=>{
 h.policyFailure=true;const response=await request(app).post('/report').send(body);
 expect(h.rows).toHaveLength(1);expect(response.status).toBe(201);expect(response.body.reviewAutomationPending).toBe(true);
});
test('post identity is canonical and server determines origin, not the client',async()=>{
 const response=await request(app).post('/report').send({...body,origin_architecture:'main',verse_type:null});
 expect(response.status).toBe(201);expect(h.rows[0]).toMatchObject({origin_architecture:'verse',verse_type:'self_verse'});
});
test('invalid/missing post and own content do not create phantom moderation entries',async()=>{
 expect((await request(app).post('/report').send({...body,subject_id:'packet:195:1943'})).status).toBe(400);
 h.post=null;expect((await request(app).post('/report').send(body)).status).toBe(404);
 h.post={id:1943,user_id:30};expect((await request(app).post('/report').send(body)).status).toBe(400);expect(h.rows).toHaveLength(0);
});

test('unowned supplied author persona is never recorded as reporter; exact own persona is permitted',async()=>{
 h.sub={id:90,user_id:28,verse_id:195};
 expect((await request(app).post('/report').send({...body,subaccount_id:90})).status).toBe(201);
 expect(h.rows[0].reporter_subaccount_id).toBeNull();h.rows=[];
 h.sub={id:91,user_id:30,verse_id:195};
 expect((await request(app).post('/report').send({...body,subaccount_id:91})).status).toBe(201);
 expect(h.rows[0].reporter_subaccount_id).toBe(91);
});
test('Main post identity remains Main regardless of forged Verse hint; failed target read is retryable 503',async()=>{
 h.post={id:1943,user_id:28,verse_id:null,verse_type:null,verse_subaccount_id:null};
 expect((await request(app).post('/report').send(body)).status).toBe(201);expect(h.rows[0].origin_architecture).toBe('main');
 h.rows=[];h.postFailure=true;expect((await request(app).post('/report').send(body)).status).toBe(503);expect(h.rows).toHaveLength(0);
});

test('a confirmed concurrent report conflict returns duplicate, not failure or a second success',async()=>{
 h.uniqueConflict=true;const response=await request(app).post('/report').send(body);expect(response.status).toBe(409);expect(h.rows).toHaveLength(1);
});

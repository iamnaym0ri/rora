// Actual pino-http + shared logger + Express over local HTTP only.
// Baseline mode evaluates only the exact base's logger options, not server startup.
import { beforeEach, expect, test } from 'vitest';
import express from 'express';
import request from 'supertest';
import pinoHttp from 'pino-http';
import { Writable } from 'node:stream';
import { get as httpGet } from 'node:http';
import { once } from 'node:events';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { createLogger } from '../shared/logger.js';
import { serializeRequest, serializeResponse, serializeError } from '../shared/logPrivacy.js';
let output, app, log;
const REQUEST_ID='b1100000-0000-4000-8000-000000000001';
const marker='PRIVATE_SENTINEL';
const records=()=>output.trim().split('\n').filter(Boolean).map(JSON.parse);
const completion=()=>records().filter(r=>['request completed','request errored','request aborted'].includes(r.msg));
beforeEach(async()=>{
  output='';
  log=createLogger({pretty:false,tracker:{capture(){}},destination:new Writable({write(c,_e,d){output+=c.toString();d();}})});
  app=express();
  app.use((req,res,next)=>{req.requestId=REQUEST_ID;res.setHeader('X-Request-ID',req.requestId);next();});
  const options=globalThis.httpLoggingBaselineOptions
    ? runInNewContext(`(${globalThis.httpLoggingBaselineOptions})`,{logger:log,serializeRequest,serializeResponse,serializeError})
    : (await import('../shared/httpRequestLogging.js')).createHttpLoggingOptions(log);
  app.use(pinoHttp(options));
});
function expectCompleted({status=200,method='GET',route}) {
  expect(completion()).toHaveLength(1);
  const row=completion()[0];
  expect(row.route).toEqual(route);
  expect(row.req.method).toBe(method);expect(row.res.statusCode).toBe(status);
  expect(row.requestId).toBe(REQUEST_ID);expect(Number.isFinite(row.responseTime)).toBe(true);
  expect(output).not.toContain(marker);
  return row;
}
test.each([['GET',200],['POST',201],['DELETE',204],['GET',403],['POST',409],['GET',503]])('%s %i logs the completed route with correlation',async(method,status)=>{
  const router=express.Router();router[method.toLowerCase()]('/items/:id',(req,res)=>res.status(status).end());app.use('/v1',router);
  const response=await request(app)[method.toLowerCase()](`/v1/items/${marker}?token=${marker}`)
    .set('Authorization',`Bearer ${marker}`).set('Cookie',`session=${marker}`);
  expect(response.status).toBe(status);expect(response.headers['x-request-id']).toBe(REQUEST_ID);
  expectCompleted({status,method,route:'/items/:id'});
});
test('handler failure keeps sanitized error and route',async()=>{
  app.get('/broken/:id',(_req,_res,next)=>next(Object.assign(Error(`failed for "${marker}"`),{code:'read_unavailable'})));
  app.use((err,_req,res,_next)=>{res.err=err;res.status(500).end();});
  await request(app).get(`/broken/${marker}`);
  expect(expectCompleted({status:500,route:'/broken/:id'}).err.code).toBe('read_unavailable');
});
test('nested dynamic mounts never enter the route label',async()=>{
  const outer=express.Router(),inner=express.Router();inner.get('/messages/:id',(_req,res)=>res.end());
  outer.use('/threads/:threadId',inner);app.use('/members/:userId',outer);
  await request(app).get(`/members/${marker}/threads/${marker}/messages/${marker}`);
  expectCompleted({route:'/messages/:id'});
});
test('configured portal mount stays secret, even when shorter than redaction heuristics',async()=>{
  const portal=express.Router();portal.get('/reports/:id',(_req,res)=>res.end());app.use(`/p/${marker}`,portal);
  await request(app).get(`/p/${marker}/reports/${marker}`);
  expectCompleted({route:'/reports/:id'});
});
test.each([404,401,429])('no matched route at status%i has a null pattern, never the URL',async status=>{
  app.use((_req,res)=>res.status(status).end());await request(app).get(`/unknown/${marker}?password=${marker}`);
  expectCompleted({status,route:null});
});
test('same leaf pattern under different mounts remains explicitly router-relative',async()=>{
  const a=express.Router(),b=express.Router();for(const router of [a,b])router.get('/:id',(_req,res)=>res.end());
  app.use('/one',a);app.use('/two',b);
  await request(app).get(`/one/${marker}`);await request(app).get(`/two/${marker}`);
  expect(completion().map(row=>row.route)).toEqual(['/:id','/:id']);expect(output).not.toContain(marker);
});
test('HEAD records method and route without a response body',async()=>{
  app.get('/read/:id',(_req,res)=>res.json({ok:true}));const res=await request(app).head(`/read/${marker}`);
  expect(res.text).toBeUndefined();expectCompleted({method:'HEAD',route:'/read/:id'});
});
test('health/root auto-log suppression remains unchanged',async()=>{
  app.get('/',(_req,res)=>res.end());app.get('/health',(_req,res)=>res.end());
  await request(app).get('/');await request(app).get('/health');expect(completion()).toEqual([]);
});
test('route-less response after routing middleware never exposes path/query/body',async()=>{
  app.use(express.json());app.use((_req,res)=>res.status(400).end());
  await request(app).post(`/unmatched/${marker}`).send({text:marker,password:marker});
  expectCompleted({status:400,method:'POST',route:null});
});
test('matching a route then failing deeper retains its declared pattern',async()=>{
  app.get('/work/:id',(_req,_res,next)=>next(Error('unavailable')));
  app.use((err,_req,res,_next)=>{res.err=err;res.status(503).end();});
  await request(app).get(`/work/${marker}`);expectCompleted({status:503,route:'/work/:id'});
});
test('server uses the tested logger options without changing request-ID or middleware ordering',()=>{
  const source=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  if(globalThis.httpLoggingBaselineOptions) return; // Baseline exercises its exact inline options above.
  expect(source).toContain('app.use(pinoHttp(createHttpLoggingOptions(logger)))');
  expect(source.indexOf('res.setHeader("X-Request-ID"')).toBeLessThan(source.indexOf('app.use(pinoHttp('));
  expect(source.indexOf('app.use(pinoHttp(')).toBeLessThan(source.indexOf('app.use(createOriginLock())'));
});

test('client disconnect records one completion with route and correlation',async()=>{
  let resolveClosed;const closed=new Promise(resolve=>{resolveClosed=resolve;});
  app.get('/stream/:id',(_req,res)=>{res.on('close',resolveClosed);res.writeHead(200);res.write('fixture');});
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  try {
    await new Promise((resolve,reject)=>{
      const req=httpGet({hostname:'127.0.0.1',port:server.address().port,path:`/stream/${marker}`},res=>{
        res.once('data',()=>{res.destroy();resolve();});res.on('error',()=>{});
      });req.on('error',reject);
    });
    await closed;expectCompleted({route:'/stream/:id'});
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
test.each([['array',['/one','/two']],['regexp',/^\/one$/],['query-looking','/one?token=PRIVATE_SENTINEL'],['fragment','/one#PRIVATE_SENTINEL']])('unsupported %s pattern cannot fall back to request URL',async(_label,path)=>{
  app.use((req,res)=>{req.route={path};res.end();});await request(app).get(`/secret/${marker}`);
  expectCompleted({route:null});
});

// Read-only deployed checks; private portal/worker addresses are never recorded.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const options = Object.fromEntries(process.argv.slice(2).map(a => { const i=a.indexOf('='); return [a.slice(2,i),a.slice(i+1)]; }));
assert.ok(options.output?.startsWith('/') && /^[0-9a-f]{40}$/.test(options.source || ''));
const receipt={at:new Date().toISOString(),expectedSource:options.source,checks:[]};
const hash = b => createHash('sha256').update(b).digest('hex');
const get = async url => fetch(url,{signal:AbortSignal.timeout(45000),headers:{accept:'application/json'}});
async function check(name, fn) { try { receipt.checks.push({name,pass:true,...await fn()}); } catch(e) { receipt.checks.push({name,pass:false,code:e.code||e.name});process.exitCode=1; } }
await check('api_health_and_source',async()=>{const r=await get('https://api.rorasocial.com/health');assert.equal(r.status,200);const h=await r.json();assert.equal(h.deployedSha,options.source);assert.equal(h.status,'ok');return {source:h.deployedSha,status:h.status,dependencies:h.checks};});
const token=process.env.PRIV_PORTAL_TOKEN;
await check('deployed_admin_bundle_exact_bytes',async()=>{
 assert.ok(token);const base=`https://api.rorasocial.com/p/${encodeURIComponent(token)}/`;
 const r=await fetch(base,{signal:AbortSignal.timeout(30000),headers:{accept:'text/html'}});assert.equal(r.status,200);const html=await r.text();
 const local=readFileSync(new URL('../priv-portal-dist/index.html',import.meta.url),'utf8');
 const assets=[...local.matchAll(/(?:src|href)="\.\/(assets\/[^"<>]+)"/g)].map(m=>m[1]);assert.ok(assets.length>=2);
 const verified=[];for(const asset of assets){assert.ok(html.includes(asset));const res=await fetch(new URL(asset,base),{signal:AbortSignal.timeout(30000)});assert.equal(res.status,200);const actual=hash(Buffer.from(await res.arrayBuffer()));const expected=hash(readFileSync(new URL(`../priv-portal-dist/${asset}`,import.meta.url)));assert.equal(actual,expected);verified.push({asset,sha256:actual});}return {assets:verified};
});
await check('moderation_detail_denies_unauthenticated',async()=>{assert.ok(token);const r=await get(`https://api.rorasocial.com/p/${encodeURIComponent(token)}/queue/item/post/-1`);assert.ok([401,403].includes(r.status));return {status:r.status};});
await check('embed_worker_health',async()=>{const base=process.env.EMBED_WORKER_URL||process.env.RORA_EMBED_WORKER_URL;assert.ok(base);const r=await get(base.replace(/\/$/,'')+'/health');assert.equal(r.status,200);const h=await r.json();assert.equal(h.ok,true);assert.equal(h.has_db,true);return {ok:h.ok,hasDatabase:h.has_db,modelLoaded:h.model_loaded};});
writeFileSync(options.output,JSON.stringify(receipt,null,2)+'\n');process.stdout.write(JSON.stringify({checks:receipt.checks.map(({name,pass,code})=>({name,pass,code}))})+'\n');

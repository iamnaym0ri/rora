import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const dir = new URL('./',import.meta.url);
const root = process.cwd();
const liveDir = path.join(root,'rora-frontend/.cache/website-live/dist');
fs.mkdirSync(liveDir,{recursive:true});
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const get = async url => {
  const r=await fetch(url,{signal:AbortSignal.timeout(30000),headers:{'cache-control':'no-cache'}});
  if(!r.ok) throw new Error(`Public asset HTTP ${r.status}: ${url}`);
  return {bytes:Buffer.from(await r.arrayBuffer()),type:r.headers.get('content-type')};
};
const origins=['https://rorasocial.com','https://app.rorasocial.com'];
const sites=[];let index;
for(const origin of origins) {
  const r=await get(origin+'/');
  const html=r.bytes.toString('utf8');
  const entry=html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
  if(!entry) throw new Error('No application entry');
  const js=await get(origin+entry);
  sites.push({origin,entry,entry_sha256:sha(js.bytes),html_sha256:sha(r.bytes),bytes:js.bytes.length});
  if(!index) index={html,entry,bytes:r.bytes};
}
if(sites[0].entry_sha256!==sites[1].entry_sha256 || sites[0].html_sha256!==sites[1].html_sha256) throw new Error('Public aliases differ');
const local=JSON.parse(fs.readFileSync(new URL('dist-manifest.json',dir)));
const queue=new Set(local.files.filter(x=>/\.(html|json|svg|txt)$/.test(x.path) && !x.path.startsWith('assets/')).map(x=>'/'+x.path));
queue.add(index.entry);
queue.add('/.well-known/apple-app-site-association');
queue.add('/apple-app-site-association');
for(const m of index.html.matchAll(/(?:src|href)="(\/[^"?#]+)"/g))queue.add(m[1]);
const results=[];
const discover = (text) => {
  for (const match of text.matchAll(/[\"'`](?:\/?assets\/|\.\/)([A-Za-z0-9_.-]+-[A-Za-z0-9_-]{6,}\.(?:js|css))[\"'`]/g)) queue.add('/assets/'+match[1]);
};
for(const asset of queue) {
  const r=await get(origins[0]+asset);
  if(/\.(js|css|json|svg)$/.test(asset) && r.type?.includes('text/html')) throw new Error(`SPA fallback masquerading as asset: ${asset}`);
  const expected=local.files.find(x=>'/'+x.path===asset);
  const hash=sha(r.bytes);
  const p=path.join(liveDir,asset.replace(/^\//,''));fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,r.bytes);
  if (/\.(js|css|html)$/.test(asset)) discover(r.bytes.toString('utf8'));
  results.push({path:asset,bytes:r.bytes.length,sha256:hash,content_type:r.type,equals_local_build:expected?expected.sha256===hash:null});
}
const entryBytes=fs.readFileSync(path.join(liveDir,index.entry.slice(1)));
for(const marker of ['data-aesthetic-large','aest-tablet-bottom-dock','/rora/main/']) if(!entryBytes.includes(marker))throw new Error(`Missing runtime marker ${marker}`);
const routes=[];
for(const route of ['/main/verses','/main/messages','/verse/aesthetics/feed']) {
  const r=await get(origins[0]+route);
  if(!r.bytes.includes(index.entry))throw new Error(`Route serves different entry: ${route}`);
  routes.push({path:route,status:200,entry:index.entry});
}
const receipt={checked_at_utc:new Date().toISOString(),status:'PASS',sites,routes,assets:results,assets_checked:results.length,all_checked_assets_equal_local_build:results.every(x=>x.equals_local_build===true),artifact_scope:'Served HTML and its complete discovered hashed JS/CSS dependency graph, plus stable public text assets; large media carried by source identity',local_manifest_sha256:sha(fs.readFileSync(new URL('dist-manifest.json',dir))),no_application_api_or_mutation_requests:true};
fs.writeFileSync(new URL('live-assets.json',dir),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({status:receipt.status,sites,assets_checked:results.length,all_checked_assets_equal_local_build:receipt.all_checked_assets_equal_local_build})+'\n');

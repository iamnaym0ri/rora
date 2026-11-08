// Release 2.2.7 deploy verification (copied from the 2.2.6 checker): passive public web checks, no sign-in, no mutation.
// 4) (2.2.7) the served app bundle on each host carries the one-line call island (126): incoming-call-island-line and
//    --incoming-call-line-scale in the entry JS/CSS, as R's local build does.
// 1) the 6 association URLs (3 hosts x assetlinks.json / apple-app-site-association): 200, application/json, no redirect,
//    bytes = R's rora-frontend/public/.well-known source.
// 2) the prerendered legal pages on the 3 hosts equal a local vite build of R's exact rora-frontend tree (built under
//    check_go client-build-check at assembly, /tmp/s116/web-dist) after normalising only the hashed bundle names.
// 3) /privacy carries every current-policy interim notice id from R's catalog, each paragraph text sha256 = catalog.
// Usage: node web.mjs <R git-archive dir> <local web-dist dir>
import fs from 'node:fs';import crypto from 'node:crypto';
const [SRC,DIST]=process.argv.slice(2);if(!SRC||!DIST)throw Error('usage: web.mjs <src> <dist>');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const hosts=['rorasocial.com','app.rorasocial.com','www.rorasocial.com'];
const catalog=JSON.parse(fs.readFileSync(SRC+'/shared/legal/catalog.json','utf8'));
const notices=Object.values(catalog.interimNotices);
const ids=notices.filter(n=>n.appliesTo.includes(catalog.current.privacy)).map(n=>n.id);
const norm=s=>s.replace(/\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(js|css)/g,'/assets/BUNDLE.$1');
const decode=s=>s.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&#x27;/g,"'").replace(/&nbsp;/g,' ');
const out={at:new Date().toISOString(),currentPrivacy:catalog.current.privacy,noticeIds:ids,associations:[],pages:[]};
for(const host of hosts)for(const file of ['assetlinks.json','apple-app-site-association']){
  const r=await fetch(`https://${host}/.well-known/${file}`,{redirect:'manual',signal:AbortSignal.timeout(30000)});const b=Buffer.from(await r.arrayBuffer());let json=false;try{JSON.parse(b);json=true;}catch{}
  const want=hash(fs.readFileSync(SRC+'/rora-frontend/public/.well-known/'+file));
  out.associations.push({host,file,http:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),sha256:hash(b),expected:want,pass:r.status===200&&!r.headers.get('location')&&/^application\/json\b/.test(r.headers.get('content-type')||'')&&json&&hash(b)===want});}
const pages={'/privacy':'public-legal/privacy.html','/terms':'public-legal/terms.html','/child-safety':'public-legal/child-safety.html','/community-guidelines':'public-legal/community-guidelines.html','/delete-account':'public-legal/delete-account.html','/legal/upcoming':'public-legal/legal/upcoming.html'};
for(const host of hosts)for(const [path,file] of Object.entries(pages)){
  const r=await fetch(`https://${host}${path}`,{redirect:'follow',signal:AbortSignal.timeout(30000)});const html=await r.text();
  const local=fs.existsSync(DIST+'/'+file)?fs.readFileSync(DIST+'/'+file,'utf8'):null;
  const rec={host,path,http:r.status,finalUrl:r.url,sha256:hash(html),equalsLocalBuildOfR:local!==null&&norm(html)===norm(local)};
  if(path==='/privacy'){rec.notices={};for(const id of ids){const m=html.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`));const n=notices.find(x=>x.id===id);
      const paras=m?[...m[0].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(x=>decode(x[1])):[];
      rec.notices[id]={present:!!m,sha256:m?hash(paras.join('\n\n')):null,pass:!!m&&hash(paras.join('\n\n'))===n.sha256};}}
  rec.pass=r.status===200&&rec.equalsLocalBuildOfR&&(!rec.notices||Object.values(rec.notices).every(x=>x.pass));out.pages.push(rec);}
out.island=[];
for(const host of hosts){const r=await fetch(`https://${host}/`,{redirect:'follow',signal:AbortSignal.timeout(30000)});const html=await r.text();
  const assets=[...new Set([...html.matchAll(/\/assets\/index-[A-Za-z0-9_-]{8}\.(?:js|css)/g)].map(m=>m[0]))];let line=false,scale=false;
  for(const a of assets){const t=await (await fetch(`https://${host}${a}`,{signal:AbortSignal.timeout(30000)})).text();line=line||t.includes('incoming-call-island-line');scale=scale||t.includes('--incoming-call-line-scale');}
  out.island.push({host,http:r.status,assets,line,scale,pass:r.status===200&&line&&scale});}
out.pass=out.island.every(x=>x.pass)&&out.associations.length===6&&out.associations.every(a=>a.pass)&&out.pages.every(p=>p.pass)&&['deletion-interim','cloudflare-edge-check'].every(i=>ids.includes(i));
fs.writeFileSync(new URL('web.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,island:out.island.map(x=>[x.host,x.assets,x.line,x.scale]),noticeIds:ids,associations:out.associations.map(a=>[a.host,a.file,a.http,a.pass]),pages:out.pages.map(p=>[p.host,p.path,p.http,p.equalsLocalBuildOfR,p.notices?Object.values(p.notices).every(x=>x.pass):'-'])},null,1));

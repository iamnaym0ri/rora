// Release 2.2.13 deploy verification (server-verify-deploy / server-mwa3rk02-273sc): the 2.2.9 checker with the 2.2.13
// markers (2.2.10 masonry, 2.2.12 call notice island; the r11 id and its new NCMEC paragraph in the bundled catalog) and the
// new Child Safety sentence on /child-safety on all three hosts.
// Release 2.2.9 deploy verification (server-verify-deploy / server-mw8xp28y-87guj): the 2.2.8 checker unchanged except the
// release id. 2.2.9 deploys no web; R's rora-frontend equals R2.2.8's, so the same markers must still be served.
// Release 2.2.8 deploy verification: passive public web checks, no sign-in, no mutation (adapted from the 2.2.7 checker;
// check_go denies a client build in this task, so the legal pages' byte equality with a local build of R is carried from
// the operator receipt's web/verification.json at eab8e6bd instead of re-derived here).
// 1) the 6 association URLs (3 hosts x assetlinks.json / apple-app-site-association): 200, application/json, no redirect,
//    bytes = R's rora-frontend/public/.well-known source.
// 2) /privacy on each host: 200 and every current-policy interim notice id from R's catalog, each paragraph text
//    sha256 = catalog; the other legal pages answer 200.
// 3) the served app bundle on each host carries 2.2.8's markers (curated-post-credit, seed_curation_v1,
//    av-phone-composer__alert--recovery) and 2.2.7's one-line island marker.
// Usage: node web.mjs <git archive of R: shared/legal/catalog.json + rora-frontend/public/.well-known>
import fs from 'node:fs';import crypto from 'node:crypto';
const [SRC]=process.argv.slice(2);if(!SRC)throw Error('usage: web.mjs <src>');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const hosts=['rorasocial.com','app.rorasocial.com','www.rorasocial.com'];
const catalog=JSON.parse(fs.readFileSync(SRC+'/shared/legal/catalog.json','utf8'));
const notices=Object.values(catalog.interimNotices);
const ids=notices.filter(n=>n.appliesTo.includes(catalog.current.privacy)).map(n=>n.id);
const decode=s=>s.replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&#x27;/g,"'").replace(/&nbsp;/g,' ');
const out={at:new Date().toISOString(),release:'c1e0562f607591bb36cc0bd63363f01a8894f86e',currentPrivacy:catalog.current.privacy,noticeIds:ids,associations:[],pages:[],bundle:[]};
for(const host of hosts)for(const file of ['assetlinks.json','apple-app-site-association']){
  const r=await fetch(`https://${host}/.well-known/${file}`,{redirect:'manual',signal:AbortSignal.timeout(30000)});const b=Buffer.from(await r.arrayBuffer());let json=false;try{JSON.parse(b);json=true;}catch{}
  const want=hash(fs.readFileSync(SRC+'/rora-frontend/public/.well-known/'+file));
  out.associations.push({host,file,http:r.status,type:r.headers.get('content-type'),location:r.headers.get('location'),sha256:hash(b),expected:want,pass:r.status===200&&!r.headers.get('location')&&/^application\/json\b/.test(r.headers.get('content-type')||'')&&json&&hash(b)===want});}
for(const host of hosts)for(const path of ['/privacy','/terms','/child-safety','/community-guidelines','/delete-account','/legal/upcoming']){
  const r=await fetch(`https://${host}${path}`,{redirect:'follow',signal:AbortSignal.timeout(30000)});const html=await r.text();
  const rec={host,path,http:r.status,finalUrl:r.url,sha256:hash(html)};
  if(path==='/privacy'){rec.notices={};for(const id of ids){const m=html.match(new RegExp(`<section[^>]*id="${id}"[\\s\\S]*?</section>`));const n=notices.find(x=>x.id===id);
      const paras=m?[...m[0].matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(x=>decode(x[1])):[];
      rec.notices[id]={present:!!m,sha256:m?hash(paras.join('\n\n')):null,pass:!!m&&hash(paras.join('\n\n'))===n.sha256};}}
  if(path==='/child-safety'){rec.newSentence=decode(html).includes('Material that matches known child sexual abuse material is reported to NCMEC automatically; other confirmed material is reported by a designated person.');}
  rec.pass=r.status===200&&(!rec.notices||Object.values(rec.notices).every(x=>x.pass))&&(path!=='/child-safety'||rec.newSentence===true);out.pages.push(rec);}
const MARK=['curated-post-credit','seed_curation_v1','av-phone-composer__alert--recovery','incoming-call-island-line','call-notice-island-body','av-phone-masonry__column','privacy:2026-11-10.r11:d28d9ff3fd6170fe','reported automatically through NCMEC'];
for(const host of hosts){const r=await fetch(`https://${host}/`,{redirect:'follow',signal:AbortSignal.timeout(30000)});const html=await r.text();
  const entry=[...new Set([...html.matchAll(/\/assets\/[A-Za-z0-9_.-]+\.(?:js|css)/g)].map(m=>m[0]))];
  const seen=new Set(),queue=[...entry],found={};for(const m of MARK)found[m]=false;let fetched=0;
  while(queue.length&&fetched<400){const a=queue.shift();if(seen.has(a))continue;seen.add(a);fetched++;
    const t=await (await fetch(`https://${host}${a}`,{signal:AbortSignal.timeout(30000)})).text();
    for(const m of MARK)if(t.includes(m))found[m]=true;
    for(const x of t.matchAll(/(?:\/assets\/|\.\/|")([A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.js)/g)){const p='/assets/'+x[1];if(!seen.has(p))queue.push(p);}}
  out.bundle.push({host,http:r.status,entry,assetsRead:fetched,found,pass:r.status===200&&MARK.every(m=>found[m])});}
out.pass=out.associations.length===6&&out.associations.every(a=>a.pass)&&out.pages.every(p=>p.pass)&&out.bundle.every(b=>b.pass);
fs.writeFileSync(new URL('web.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({pass:out.pass,noticeIds:ids,associations:out.associations.map(a=>[a.host,a.file,a.http,a.pass]),pages:out.pages.map(p=>[p.host,p.path,p.http,p.pass]),bundle:out.bundle.map(b=>[b.host,b.assetsRead,b.found])},null,1));

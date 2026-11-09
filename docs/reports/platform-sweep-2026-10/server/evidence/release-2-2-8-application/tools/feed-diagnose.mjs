// Release 2.2.8 smoke diagnostic (new; read-only API reads as account 30, session minted and dropped through R2.2.8's
// e2eSession.mjs, ledgered). After smoke228 reads reported one repeated post id across its 3 feed pages: reads the same
// 3 pages twice (two independent page sequences) and records, for each repeated id, the pages and positions it appears
// at, and whether any single page repeats an id, a cover or a seedAssetId. Ids and positions only; no content.
import fs from 'node:fs';
import {BASE,env} from './db.mjs';
Object.assign(process.env,env());
const {mintSession,dropSession}=await import('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/scripts/intelligence/e2eSession.mjs');
const API='https://api.rorasocial.com',ACTOR=30,VT='aesthetics';
const ledger=BASE+'/smoke/ledger.jsonl',social=BASE+'/../../social-ledger.md';
const log=o=>{const r={at:new Date().toISOString(),...o};fs.appendFileSync(ledger,JSON.stringify(r)+'\n');fs.appendFileSync(social,'\n- R2.2.8 operator: `'+JSON.stringify(r)+'`\n');console.log(JSON.stringify(r));};
let s=null;
async function get(path){const headers={'user-agent':'Mozilla/5.0 Rora-release228-smoke',accept:'application/json','x-requested-with':'XMLHttpRequest',origin:'https://rorasocial.com',referer:'https://rorasocial.com/',cookie:[...s.jar].map(([k,v])=>k+'='+v).join('; ')};
 const r=await fetch(API+path,{headers,redirect:'manual',signal:AbortSignal.timeout(120000)});for(const c of r.headers.getSetCookie?.()||[]){const kv=c.split(';')[0],i=kv.indexOf('=');s.jar.set(kv.slice(0,i).trim(),kv.slice(i+1).trim());}
 return {status:r.status,json:await r.json().catch(()=>null)};}
const cover=i=>i?.media?.[0]?.url??i?.mediaUrls?.[0]??null;
try{
 const m=await mintSession({userId:ACTOR,connectionString:process.env.DATABASE_URL,secret:process.env.SESSION_SECRET,ttlMs:15*60*1000});
 const i=m.cookie.indexOf('=');s={sid:m.sid,jar:new Map([[m.cookie.slice(0,i),m.cookie.slice(i+1)]])};log({step:'diagnose_session_minted',account:ACTOR,ttlMinutes:15});
 const runs=[];
 for(let run=0;run<2;run++){let cursor=null;const pages=[];
  for(let p=0;p<3;p++){const r=await get(`/verses/feed?verseType=${VT}&mode=media&limit=48`+(cursor?`&cursor=${encodeURIComponent(cursor)}`:''));
   const items=r.json?.items||[];pages.push(items.map(x=>({id:String(x.id),cover:cover(x),seed:x.curation?.seedAssetId??null})));cursor=r.json?.nextCursor;if(!cursor)break;}
  const within=pages.map(pg=>({ids:pg.length-new Set(pg.map(x=>x.id)).size,covers:pg.length-new Set(pg.map(x=>x.cover)).size,seeds:pg.length-new Set(pg.map(x=>x.seed)).size}));
  const where=new Map();pages.forEach((pg,pi)=>pg.forEach((x,xi)=>{if(!where.has(x.id))where.set(x.id,[]);where.get(x.id).push({page:pi,position:xi});}));
  const repeated=[...where].filter(([,w])=>w.length>1).map(([id,w])=>({postId:id,at:w}));
  const all=pages.flat();const coverOwners=new Map();for(const x of all){if(!coverOwners.has(x.cover))coverOwners.set(x.cover,new Set());coverOwners.get(x.cover).add(x.id);}
  const seedOwners=new Map();for(const x of all){if(!seedOwners.has(x.seed))seedOwners.set(x.seed,new Set());seedOwners.get(x.seed).add(x.id);}
  const distinctPostsSharingCover=[...coverOwners.values()].filter(v=>v.size>1).length,distinctPostsSharingSeed=[...seedOwners.values()].filter(v=>v.size>1).length;
  runs.push({run,pages:pages.map(p=>p.length),withinPageRepeats:within,repeatedAcrossPages:repeated,distinctPostsSharingCover,distinctPostsSharingSeed});
  log({step:'feed_diagnose',run,pages:pages.map(p=>p.length),withinPageRepeats:within,repeatedAcrossPages:repeated,distinctPostsSharingCover,distinctPostsSharingSeed});
 }
 fs.writeFileSync(BASE+'/smoke/feed-diagnose.json',JSON.stringify({at:new Date().toISOString(),runs},null,2)+'\n');
}catch(e){log({step:'ERROR',message:String(e.message).slice(0,200)});process.exitCode=1;}
finally{if(s){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});log({step:'diagnose_session_dropped',account:ACTOR});}catch(e){log({step:'session_drop_failed',account:ACTOR});process.exitCode=1;}}}

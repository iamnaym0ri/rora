// Release 2.2.8 smoke diagnostic (new; READ ONLY: GET requests and READ ONLY DB counts; session minted and dropped
// through R2.2.8's e2eSession.mjs, ledgered). After POST /verses/posts/3441/like answered 404 for account 30 with
// nothing written: GET /verses/posts/:postId/comments runs the same post lookup (verseModel.getVersePost -> rpc
// get_verse_post(viewer, post), which selects only the viewer's OWN post) and the same resolvePostPrivateAccess as the
// like, comment and board routes, without writing. It is read for (a) the @rora target 3441, (b) the newest public
// Aesthetic post by another member, (c) the newest Aesthetic post account 30 authored (control). Ids, statuses and
// error strings only.
import fs from 'node:fs';
import {BASE,env,ro} from './db.mjs';
Object.assign(process.env,env());
const {mintSession,dropSession}=await import('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/scripts/intelligence/e2eSession.mjs');
const API='https://api.rorasocial.com',ACTOR=30,VT='aesthetics';
const ledger=BASE+'/smoke/ledger.jsonl',social=BASE+'/../../social-ledger.md';
const log=o=>{const r={at:new Date().toISOString(),...o};fs.appendFileSync(ledger,JSON.stringify(r)+'\n');fs.appendFileSync(social,'\n- R2.2.8 operator: `'+JSON.stringify(r)+'`\n');console.log(JSON.stringify(r));};
const OID=Number(JSON.parse(fs.readFileSync(BASE+'/p0/catalog.json')).operator.official.id);
let s=null;
async function get(path){const headers={'user-agent':'Mozilla/5.0 Rora-release228-smoke',accept:'application/json','x-requested-with':'XMLHttpRequest',origin:'https://rorasocial.com',referer:'https://rorasocial.com/',cookie:[...s.jar].map(([k,v])=>k+'='+v).join('; ')};
 const r=await fetch(API+path,{headers,redirect:'manual',signal:AbortSignal.timeout(120000)});return {status:r.status,json:await r.json().catch(()=>null)};}
try{
 const ids=await ro('operator',async q=>({other:await q(`SELECT p.id::text id FROM public.rora_posts p WHERE p.verse_type='aesthetics' AND p.scope='verse' AND p.visibility='public' AND p.user_id NOT IN ($1,$2) ORDER BY p.created_at DESC LIMIT 1`,[ACTOR,OID]),
  own:await q(`SELECT p.id::text id FROM public.rora_posts p WHERE p.verse_type='aesthetics' AND p.scope='verse' AND p.user_id=$1 ORDER BY p.created_at DESC LIMIT 1`,[ACTOR]),
  rpcTarget:await q(`SELECT (r).id IS NOT NULL found FROM (SELECT public.get_verse_post($1,3441) r) x`,[ACTOR])}));
 const m=await mintSession({userId:ACTOR,connectionString:process.env.DATABASE_URL,secret:process.env.SESSION_SECRET,ttlMs:10*60*1000});
 const i=m.cookie.indexOf('=');s={sid:m.sid,jar:new Map([[m.cookie.slice(0,i),m.cookie.slice(i+1)]])};log({step:'authority_session_minted',account:ACTOR,ttlMinutes:10});
 const out={at:new Date().toISOString(),getVersePostFindsTargetForViewer:ids.rpcTarget[0]?.found??null,reads:[]};
 for(const [label,id] of [['official_target',3441],['other_member_public',ids.other[0]?.id],['own_control',ids.own[0]?.id]]){
  if(!id){out.reads.push({label,postId:null,note:'none exists'});log({step:'authority_read',label,postId:null});continue;}
  const r=await get(`/verses/posts/${id}/comments?verseType=${VT}`);
  const row={label,postId:Number(id),http:r.status,error:r.json?.error??null,comments:Array.isArray(r.json?.comments)?r.json.comments.length:null};
  out.reads.push(row);log({step:'authority_read',...row});
 }
 fs.writeFileSync(BASE+'/smoke/authority-diagnose.json',JSON.stringify(out,null,2)+'\n');
}catch(e){log({step:'ERROR',message:String(e.message).slice(0,200)});process.exitCode=1;}
finally{if(s){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});log({step:'authority_session_dropped',account:ACTOR});}catch(e){log({step:'session_drop_failed',account:ACTOR});process.exitCode=1;}}}

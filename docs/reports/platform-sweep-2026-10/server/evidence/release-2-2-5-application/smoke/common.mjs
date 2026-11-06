// Owner-granted production smoke. All credentials/session material remain in memory.
import fs from 'node:fs';import crypto from 'node:crypto';
import {BASE,env,ro,require} from '../tools/db.mjs';
export {BASE,ro,require};export const DIR=BASE+'/smoke';
Object.assign(process.env,env());
const {mintSession,dropSession}=await import('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/scripts/intelligence/e2eSession.mjs');
const sessions=new Map();export const statePath=DIR+'/fixtures.json';export const state=fs.existsSync(statePath)?JSON.parse(fs.readFileSync(statePath)):{};
export const save=()=>fs.writeFileSync(statePath,JSON.stringify(state,null,2)+'\n');
export const hash=b=>crypto.createHash('sha256').update(b).digest('hex');export const uuid=()=>crypto.randomUUID();
export function log(o){const r={at:new Date().toISOString(),...o};fs.appendFileSync(DIR+'/ledger.jsonl',JSON.stringify(r)+'\n');fs.appendFileSync(BASE+'/../../social-ledger.md','\n- R2.2.5 operator: `'+JSON.stringify(r)+'`\n');console.log(JSON.stringify(r));}
export function must(v,label){if(!v)throw Error(label);}
export async function request(actor,method,path,{body,form,key,binary=false}={}){
 const s=actor==null?null:sessions.get(actor);must(actor==null||s,'session missing');must(path.startsWith('/'),'relative API path required');
 const headers={'user-agent':'Mozilla/5.0 Rora-release225-smoke',accept:binary?'*/*':'application/json','x-requested-with':'XMLHttpRequest',origin:'https://rorasocial.com',referer:'https://rorasocial.com/'};
 if(s){headers.cookie=[...s.jar].map(([k,v])=>k+'='+v).join('; ');if(s.csrf&&method!=='GET')headers['x-csrf-token']=s.csrf;}
 if(body)headers['content-type']='application/json';if(key)headers['idempotency-key']=key;
 const r=await fetch('https://api.rorasocial.com'+path,{method,headers,body:form||(body?JSON.stringify(body):undefined),redirect:'manual',signal:AbortSignal.timeout(180000)});
 if(s)for(const c of r.headers.getSetCookie?.()||[]){const kv=c.split(';')[0],i=kv.indexOf('=');s.jar.set(kv.slice(0,i),kv.slice(i+1));}
 const bytes=Buffer.from(await r.arrayBuffer());let json=null;try{json=JSON.parse(bytes)}catch{}
 return {status:r.status,json,bytes,type:r.headers.get('content-type'),cache:r.headers.get('cache-control'),location:r.headers.get('location')};
}
export async function session(actor){if(sessions.has(actor))return;must([28,30,50].includes(actor),'unauthorized smoke actor');
 const m=await mintSession({userId:actor,connectionString:process.env.DATABASE_URL,secret:process.env.SESSION_SECRET,ttlMs:30*60*1000});const i=m.cookie.indexOf('=');sessions.set(actor,{sid:m.sid,jar:new Map([[m.cookie.slice(0,i),m.cookie.slice(i+1)]])});log({step:'session_minted',actor,ttlMinutes:30});
 const c=await request(actor,'GET','/rora/main/csrf');sessions.get(actor).csrf=c.json?.token;
 const me=await request(actor,'GET','/rora/main/me');const id=me.json?.user?.id??me.json?.id??me.json?.account?.id;log({step:'session_verified',actor,csrf:c.status,me:me.status,identityMatches:Number(id)===actor});must(c.status===200&&sessions.get(actor).csrf&&Number(id)===actor,'session not accepted');
}
export async function run(fn){try{await fn()}catch(e){log({step:'ERROR',code:e.code??null,message:e instanceof TypeError?'transport_or_helper_type_error':String(e.message).slice(0,180)});process.exitCode=1;}finally{for(const [actor,s] of sessions){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});log({step:'session_dropped',actor});}catch(e){log({step:'session_drop_failed',actor,code:e.code??null});process.exitCode=1;}}}}

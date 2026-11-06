// Grant step6 only, after smoke. Read-only exact supplied identities; never resend.
import fs from 'node:fs';import {BASE,ro} from './db.mjs';
const subjects=[{label:'4-Nov cold-focus',verse:1,at:'2026-11-04T21:11:14Z',caption:'[sweep-test] iPhone 225 cold-focus deletion 20261104'},
 {label:'5-Nov author-parity',verse:138,at:'2026-11-05T09:19:03Z',operation:'f7fa063d-9353-47aa-8acf-6a7507b1667e',caption:'[sweep-test] iPhone 225 author parity 20261105'}];
const proof=await ro('operator',async q=>{const items=[];for(const s of subjects){
 const exact=await q('SELECT id,created_at FROM public.rora_posts WHERE user_id=28 AND verse_id::text=$1 AND text_content=$2 ORDER BY created_at',[String(s.verse),s.caption]);
 const operation=s.operation?await q('SELECT id,created_at FROM public.rora_posts WHERE user_id=28 AND verse_id::text=$1 AND metadata::text LIKE $2 ORDER BY created_at',[String(s.verse),'%'+s.operation+'%']):[];
 const time=await q("SELECT count(*)::int count FROM public.rora_posts WHERE user_id=28 AND verse_id::text=$1 AND created_at BETWEEN $2::timestamptz-interval '5 seconds' AND $2::timestamptz+interval '5 seconds'",[String(s.verse),s.at]);
 items.push({label:s.label,verseId:s.verse,at:s.at,captionIdentityMatches:exact,operationIdentityMatches:operation,timeWindowCount:time[0].count,retainedIdentityMatchCount:new Set([...exact,...operation].map(x=>String(x.id))).size,originalCreateDeleteOutcome:'UNKNOWN: no original authoritative post ID or historical receipt supplied; no resend'});
 }return {items};});
const out={at:new Date().toISOString(),...proof,needsLedgeredRemoval:proof.items.some(x=>x.retainedIdentityMatchCount>0)};fs.writeFileSync(BASE+'/smoke/historical-reconciliation.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));if(out.needsLedgeredRemoval)process.exitCode=1;

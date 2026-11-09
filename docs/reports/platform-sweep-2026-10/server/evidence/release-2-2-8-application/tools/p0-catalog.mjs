// Release 2.2.8 P0 prerequisite catalog reads (proposal section 4 item 4; grant step 1). Retarget of
// release-2-2-7-application/tools/p0-catalog.mjs (1a011eb6…) for migrations 48, 50 and 49.
// Every transaction is REPEATABLE READ READ ONLY and rolled back (db.mjs). Names, definitions' md5 and counts only.
// - The committed round-228 reads (live-read.mjs, live-runtime.mjs, live-triggers.mjs) were rerun unedited, as
//   rora_audit_ro, from a scratch copy (they write beside themselves; the export stays an exact archive). Their results
//   are copied to p0/round-228-rerun/ and compared here with the committed .json in the R export.
// - rora_audit_ro: the stated expectations (no new function anywhere, keys/indexes, service_role rights, PG 17, locks)
//   and the baseline catalog (relations, policies, indexes, triggers, table privileges, every public function's md5 and
//   ACL) that the post-apply verification compares against.
// - operator connection (READ ONLY): what the audit role may not read: the like share of the seed events and 49's
//   expected size (counts only), the official account's id, personas, private settings and activity count (the smoke's
//   baselines), account 30's Aesthetic persona and board count, the deletion worker state.
//   node p0-catalog.mjs <rerun dir>
import fs from 'node:fs';
import {ro,save,BASE} from './db.mjs';
const RERUN=process.argv[2];if(!RERUN||!fs.existsSync(RERUN+'/live-read.json'))throw Error('usage: p0-catalog.mjs <rerun dir>');
const CAP='/home/iamnaym0ri/rora-ps-release228/src/docs/reports/platform-sweep-2026-10/server/evidence/round-228/';
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// 1. The committed reads, rerun, against their committed results
const diff=(a,b,path='')=>{if(typeof a!==typeof b||Array.isArray(a)!==Array.isArray(b))return [{path,from:a,to:b}];
 if(a&&typeof a==='object'){if(Array.isArray(a)&&a.length!==b.length)return [{path:path+'.length',from:a.length,to:b.length}];
  return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>k!=='startedAt').flatMap(k=>diff(a[k],b[k],path+'.'+k));}
 return a===b?[]:[{path,from:a,to:b}];};
fs.mkdirSync(BASE+'/p0/round-228-rerun',{recursive:true});
const rerun={};
for(const f of ['live-read.json','live-runtime.json','live-triggers.json']){
 const committed=JSON.parse(fs.readFileSync(CAP+f,'utf8')),now=JSON.parse(fs.readFileSync(RERUN+'/'+f,'utf8'));
 fs.copyFileSync(RERUN+'/'+f,BASE+'/p0/round-228-rerun/'+f);
 rerun[f]={committedAt:committed.startedAt,rerunAt:now.startedAt,identity:now.identity,sessionRole:now.sessionRole,readOnly:now.readOnly,diffs:diff(committed,now),now};
 check(`rerun ${f}: rora_audit_ro, READ ONLY`,now.identity==='audit'&&now.sessionRole==='rora_audit_ro'&&now.readOnly==='on');
}
check('rerun live-read.json: only row/value counts differ from the committed capture (catalog identical)',rerun['live-read.json'].diffs.every(d=>/^\.(count|values)\./.test(d.path)),rerun['live-read.json'].diffs);
check('rerun live-runtime.json identical to the committed capture',rerun['live-runtime.json'].diffs.length===0,rerun['live-runtime.json'].diffs);
check('rerun live-triggers.json identical to the committed capture',rerun['live-triggers.json'].diffs.length===0,rerun['live-triggers.json'].diffs);
const lr=rerun['live-read.json'].now,rt=rerun['live-runtime.json'].now;
const fnMd5=sig=>lr.funcs.rows.find(f=>f.sig.startsWith(sig+'('))?.md5;
check('promote_seed_asset_to_post md5 d97f63cd (unchanged)',fnMd5('promote_seed_asset_to_post')?.startsWith('d97f63cd'),fnMd5('promote_seed_asset_to_post'));
check('toggle_like md5 8e8d8352 (unchanged)',fnMd5('toggle_like')?.startsWith('8e8d8352'),fnMd5('toggle_like'));
check('account_is_hidden md5 cf7e8f77 (unchanged)',rt.accountIsHiddenMd5?.startsWith('cf7e8f77'),rt.accountIsHiddenMd5);
check('verse_feed_candidates_v1 f3a872f2 and verse_post_detail_v1 d1af9fb0 (unchanged)',fnMd5('verse_feed_candidates_v1')?.startsWith('f3a872f2')&&fnMd5('verse_post_detail_v1')?.startsWith('d1af9fb0'));
const con=lr.constraints.rows,idx=lr.indexes.rows;
check('rora_post_likes PK (post_id, user_id)',con.some(c=>c.tbl==='rora_post_likes'&&c.contype==='p'&&c.def==='PRIMARY KEY (post_id, user_id)'));
check('unique partial verse_seed_assets_promoted_post_id_uidx',idx.some(i=>i.idx==='verse_seed_assets_promoted_post_id_uidx'&&i.uniq===true&&i.valid===true&&/WHERE \(promoted_post_id IS NOT NULL\)$/.test(i.def)));
{const tp=rt.tablePrivileges.rows;const T=['rora_post_likes','rora_posts','verse_seed_assets','verse_seed_asset_events','verse_sub_accounts'];
 check('service_role SELECT/INSERT/UPDATE on the 5 tables',T.every(t=>['SELECT','INSERT','UPDATE'].every(p=>tp.find(x=>x.t===t&&x.p===p)?.ok===true)),tp.filter(x=>x.p!=='DELETE'));
 check('service_role EXECUTE on account_is_hidden, toggle_like and promote_seed_asset_to_post',rt.functionPrivileges.rows.length===3&&rt.functionPrivileges.rows.every(f=>f.ok===true));
 check('service_role BYPASSRLS',rt.serviceRole.rows.find(r=>r.rolname==='service_role')?.rolbypassrls===true);}
// 2. Audit-role expectations and the baseline catalog
const TABLES=['rora_post_likes','rora_posts','verse_seed_assets','verse_seed_asset_events','verse_sub_accounts','verse_activity_events','verse_boards','verse_board_items','verse_user_settings'];
const NEW=['ensure_post_like_v1','carry_seed_asset_likes_v1','promote_seed_asset_with_likes_v1'];
const audit=await ro('audit',async q=>({
 newFunctions:await q(`SELECT p.oid::regprocedure::text sig,n.nspname schema FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.proname=ANY($1)`,[NEW]),
 relations:await q(`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1`,[TABLES]),
 policies:await q(`SELECT tablename table_name,policyname name,roles::text roles,cmd,md5(coalesce(qual,'')||'|'||coalesce(with_check,'')) expr_md5 FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 indexes:await q(`SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 triggers:await q(`SELECT c.relname table_name,t.tgname name,t.tgenabled::text enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,[TABLES]),
 tablePrivileges:await q(`SELECT t tbl,r role,has_table_privilege(r,('public.'||t)::regclass,'SELECT') sel,has_table_privilege(r,('public.'||t)::regclass,'INSERT') ins,has_table_privilege(r,('public.'||t)::regclass,'UPDATE') upd,has_table_privilege(r,('public.'||t)::regclass,'DELETE') del FROM unnest($1::text[]) t,unnest(ARRAY['anon','authenticated','service_role']) r ORDER BY 1,2`,[TABLES]),
 functions:await q(`SELECT p.oid::regprocedure::text sig,md5(pg_get_functiondef(p.oid)) def_md5,p.proacl::text acl,p.prosecdef definer,array_to_string(p.proconfig,'|') config FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prokind IN ('f','p') ORDER BY 1`),
 locks:await q(`SELECT c.relname,l.mode,count(*)::int n FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE l.pid<>pg_backend_pid() AND c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND l.mode NOT IN ('AccessShareLock') GROUP BY 1,2 ORDER BY 1,2`,[TABLES]),
 serverVersion:await q(`SELECT current_setting('server_version') v,current_setting('server_version_num')::int n`),
}));
check('none of ensure_post_like_v1, carry_seed_asset_likes_v1, promote_seed_asset_with_likes_v1 exists (any schema)',audit.newFunctions.length===0,audit.newFunctions);
check('PG 17',Math.floor(audit.serverVersion[0].n/10000)===17,audit.serverVersion[0]);
check('no other session holds a write-class lock on a target relation',audit.locks.length===0,audit.locks);
// 3. Operator counts (READ ONLY)
const op=await ro('operator',async q=>{
 const official=await q(`SELECT id::bigint id FROM public.rora WHERE username='rora'`);
 const oid=official.length===1?official[0].id:null;
 return {official:{matches:official.length,id:oid},
  officialPersonas:oid?await q(`SELECT versetype,count(*)::int n FROM public.verse_sub_accounts WHERE user_id=$1 GROUP BY 1 ORDER BY 1`,[oid]):[],
  officialPrivateSettings:oid?await q(`SELECT count(*)::int n FROM public.verse_user_settings WHERE user_id=$1 AND settings #>> '{privacy,accountPrivate}'='true'`,[oid]):[],
  officialPrivateLegacy:oid?await q(`SELECT count(*)::int n FROM public.verse_sub_accounts WHERE user_id=$1 AND 'true' IN (coalesce(acc_settings #>> '{privacy,accountPrivate}',''),coalesce(acc_settings #>> '{settings,privacy,accountPrivate}',''),coalesce(acc_settings #>> '{verse_settings,privacy,accountPrivate}',''),coalesce(acc_settings #>> '{verseSettings,privacy,accountPrivate}',''))`,[oid]):[],
  officialActivity:oid?await q(`SELECT count(*)::int n,max(e.created_at) latest FROM public.verse_activity_events e WHERE e.recipient_sub_acc_id IN (SELECT id FROM public.verse_sub_accounts WHERE user_id=$1)`,[oid]):[],
  officialPosts:oid?await q(`SELECT count(*)::int n FROM public.rora_posts WHERE user_id=$1`,[oid]):[],
  promotedAssets:await q(`SELECT count(*)::int n FROM public.verse_seed_assets WHERE promoted_post_id IS NOT NULL`),
  promotedByOfficial:oid?await q(`SELECT count(*)::int n FROM public.verse_seed_assets a JOIN public.rora_posts p ON p.id=a.promoted_post_id WHERE p.user_id=$1`,[oid]):[],
  seedEvents:await q(`SELECT event_type,count(*)::int n,max(created_at) latest FROM public.verse_seed_asset_events GROUP BY 1 ORDER BY 1`),
  m49Preview:await q(`WITH carryable AS (
     SELECT a.promoted_post_id AS post_id, s.user_id::bigint AS user_id, min(e.created_at) AS liked_at
       FROM public.verse_seed_asset_events e JOIN public.verse_seed_assets a ON a.id=e.asset_id JOIN public.verse_sub_accounts s ON s.id=e.subaccount_id
      WHERE e.event_type='like' AND a.promoted_post_id IS NOT NULL AND s.user_id IS NOT NULL GROUP BY 1,2)
   SELECT count(*)::int pairs,count(DISTINCT c.post_id)::int posts,
          count(*) FILTER (WHERE l.post_id IS NOT NULL)::int already_liked,
          count(*) FILTER (WHERE l.post_id IS NULL AND public.account_is_hidden(c.user_id) IS TRUE)::int hidden_skipped,
          count(*) FILTER (WHERE l.post_id IS NULL AND public.account_is_hidden(c.user_id) IS NOT TRUE)::int expected_inserts,
          count(*) FILTER (WHERE l.created_at = c.liked_at)::int marker_dated_now
     FROM carryable c LEFT JOIN public.rora_post_likes l ON l.post_id=c.post_id AND l.user_id=c.user_id`),
  m49Assets:await q(`SELECT count(*)::int n FROM public.verse_seed_assets a WHERE a.promoted_post_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.verse_seed_asset_events e WHERE e.asset_id=a.id AND e.event_type='like')`),
  likeEventsNotPost:await q(`SELECT count(*)::int n FROM public.verse_seed_asset_events e JOIN public.verse_seed_assets a ON a.id=e.asset_id WHERE e.event_type='like' AND a.promoted_post_id IS NULL`),
  duplicateLikes:await q(`SELECT count(*)::int n FROM (SELECT 1 FROM public.rora_post_likes GROUP BY post_id,user_id HAVING count(*)>1) d`),
  account30:await q(`SELECT versetype,count(*)::int n FROM public.verse_sub_accounts WHERE user_id=30 GROUP BY 1 ORDER BY 1`),
  account30Boards:await q(`SELECT b.verse_type,b.is_private,count(*)::int n FROM public.verse_boards b JOIN public.verse_sub_accounts s ON s.id=b.subaccount_id WHERE s.user_id=30 GROUP BY 1,2 ORDER BY 1,2`),
  deletionWorker:await q(`SELECT name,error_code FROM public.essential_worker_state WHERE name='essential.account_deletion'`),
  verifications:await q(`SELECT state,count(*)::int n,count(*) FILTER (WHERE completed_at IS NOT NULL)::int completed FROM public.account_deletion_verifications GROUP BY state ORDER BY state`),
  admissionsAwaitingReview:await q(`SELECT count(*)::int n FROM public.media_admissions WHERE state='awaiting_review'`),
 };
});
check('exactly one official @rora account (username lookup the API uses)',op.official.matches===1,{matches:op.official.matches});
check('official account: no private persona (settings table and legacy sub-account settings; expected 0)',op.officialPrivateSettings[0]?.n===0&&op.officialPrivateLegacy[0]?.n===0,{settings:op.officialPrivateSettings[0]?.n,legacy:op.officialPrivateLegacy[0]?.n});
check('no duplicate (post, user) like',op.duplicateLikes[0].n===0);
check('49 size recorded (counts only)',true,{m49Assets:op.m49Assets[0].n,...op.m49Preview[0]});
const out={at:new Date().toISOString(),identities:{audit:audit.identity,operator:op.identity},rerun:Object.fromEntries(Object.entries(rerun).map(([k,v])=>[k,{committedAt:v.committedAt,rerunAt:v.rerunAt,identity:v.identity,sessionRole:v.sessionRole,readOnly:v.readOnly,diffs:v.diffs}])),checks,audit,operator:op,pass:checks.every(c=>c.pass)};
save('p0/catalog.json',out);
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(c=>!c.pass),functions:audit.functions.length,official:op.official,officialPersonas:op.officialPersonas,officialActivity:op.officialActivity[0],officialPosts:op.officialPosts[0],promotedAssets:op.promotedAssets[0],promotedByOfficial:op.promotedByOfficial[0],seedEvents:op.seedEvents,m49Assets:op.m49Assets[0],m49Preview:op.m49Preview[0],likeEventsNotPost:op.likeEventsNotPost[0],account30:op.account30,account30Boards:op.account30Boards,deletionWorker:op.deletionWorker[0]?.error_code,verifications:op.verifications,awaitingReview:op.admissionsAwaitingReview[0].n,rerunCountDiffs:rerun['live-read.json'].diffs},null,1));
if(!out.pass)process.exitCode=1;

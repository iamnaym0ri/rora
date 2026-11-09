// Owner-granted 2.2.9 smoke (retarget of release-2-2-8-application/tools/smoke228.mjs 230c59d7…: R, the ledger label,
// the user agent and the evidence path; the official id from this session's p0/catalog.json), grant step 3 and
// proposal section 4. Its 2.2.8 header follows. Owner-granted 2.2.8 smoke, grant step 6 and proposal section 6 table. Owner-controlled fixture account 30 only, on existing @rora Pexels posts in the Aesthetic
// Verse (predefined: verseType aesthetics, no verseId), plus unauthenticated requests. New transient sessions through
// R2.2.9's backend-logic/scripts/intelligence/e2eSession.mjs (sha256 9ba62edf…, = R's blob), each dropped after.
// Every action is reversed and ledgered; nothing is reported, no seed event is sent, no refusal is provoked, no
// username is recorded (the official account is named by its id from p0/catalog.json). Read-only DB counts through
// the operator connection (READ ONLY, rolled back). No automatic retry: a recorded action is never repeated.
//   node smoke228.mjs reads | like | comment | board
import fs from 'node:fs';import crypto from 'node:crypto';
import {BASE,env,ro} from './db.mjs';
Object.assign(process.env,env());
const {mintSession,dropSession}=await import('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/scripts/intelligence/e2eSession.mjs');
const API='https://api.rorasocial.com',DIR=BASE+'/smoke';fs.mkdirSync(DIR,{recursive:true});
const R='4b679c6d2d87ff67f0890fc0ebfed2393c2fe747';
const statePath=DIR+'/fixtures.json',ledger=DIR+'/ledger.jsonl',social=BASE+'/../../social-ledger.md';
const state=fs.existsSync(statePath)?JSON.parse(fs.readFileSync(statePath)):{};
const OID=Number(JSON.parse(fs.readFileSync(BASE+'/p0/catalog.json')).operator.official.id);
const sessions=new Map();
const ACTOR=30,VT='aesthetics';
const log=o=>{const r={at:new Date().toISOString(),...o};fs.appendFileSync(ledger,JSON.stringify(r)+'\n');fs.appendFileSync(social,'\n- R2.2.9 operator: `'+JSON.stringify(r)+'`\n');console.log(JSON.stringify(r));};
const save=()=>fs.writeFileSync(statePath,JSON.stringify(state,null,2)+'\n');
const must=(v,label)=>{if(!v)throw Error(label);};
const http=u=>typeof u==='string'&&/^https?:\/\//.test(u);
async function request(userId,method,path,{body,headers:extra}={}){
 must(path.startsWith('/'),'API-relative path required');
 const s=userId==null?null:sessions.get(userId);must(userId==null||s,'session missing');
 const headers={'user-agent':'Mozilla/5.0 Rora-release229-smoke',accept:'application/json','x-requested-with':'XMLHttpRequest',origin:'https://rorasocial.com',referer:'https://rorasocial.com/',...(extra||{})};
 if(s){headers.cookie=[...s.jar].map(([k,v])=>k+'='+v).join('; ');if(s.csrf&&method!=='GET')headers['x-csrf-token']=s.csrf;}
 if(body)headers['content-type']='application/json';
 const r=await fetch(API+path,{method,headers,body:body?JSON.stringify(body):undefined,redirect:'manual',signal:AbortSignal.timeout(120000)});
 if(s)for(const c of r.headers.getSetCookie?.()||[]){const kv=c.split(';')[0],i=kv.indexOf('=');s.jar.set(kv.slice(0,i).trim(),kv.slice(i+1).trim());}
 const bytes=Buffer.from(await r.arrayBuffer());let json=null;try{json=JSON.parse(bytes.toString())}catch{}
 return {status:r.status,json};
}
async function session(userId){
 if(sessions.has(userId))return;must(userId===ACTOR,'unauthorized smoke actor');
 const m=await mintSession({userId,connectionString:process.env.DATABASE_URL,secret:process.env.SESSION_SECRET,ttlMs:30*60*1000});
 const i=m.cookie.indexOf('=');sessions.set(userId,{sid:m.sid,jar:new Map([[m.cookie.slice(0,i),m.cookie.slice(i+1)]]),csrf:null});
 log({step:'session_minted',account:userId,ttlMinutes:30});
 const c=await request(userId,'GET','/rora/main/csrf');sessions.get(userId).csrf=c.json?.token;
 const me=await request(userId,'GET','/rora/main/me');const id=me.json?.user?.id??me.json?.id??me.json?.account?.id;
 log({step:'session_verified',account:userId,csrf:c.status,me:me.status,identityMatches:Number(id)===userId});
 must(c.status===200&&sessions.get(userId).csrf&&Number(id)===userId,'session not accepted');
}
const officialActivity=async()=>(await ro('operator',async q=>({n:await q(`SELECT count(*)::int n FROM public.verse_activity_events WHERE recipient_sub_acc_id IN (SELECT id FROM public.verse_sub_accounts WHERE user_id=$1)`,[OID])}))).n[0].n;
const likeRows=async postId=>(await ro('operator',async q=>({n:await q(`SELECT count(*)::int n FROM public.rora_post_likes WHERE post_id=$1 AND user_id=$2`,[postId,ACTOR])}))).n[0].n;
const focus=async postId=>{const r=await request(ACTOR,'GET',`/verses/feed/item?postId=${postId}&verseType=${VT}`);const p=r.json?.post;
 return {http:r.status,postId:p?.id??null,author:p?.user_id??p?.user_profile?.id??null,likedByMe:p?.liked_by_me??null,likeCount:p?.like_count??null,commentCount:p?.comment_count??null,curation:p?.curation?{contract:p.curation.contract,seedId:p.curation.seedId,seedAssetId:p.curation.seedAssetId,platform:p.curation.source?.platform??null,creatorUrl:http(p.curation.creator?.url),licenseUrl:http(p.curation.license?.url),label:p.curation.label}:null};};
const isOfficial=i=>Number(i?.user_id)===OID||Number(i?.user_profile?.id)===OID;
async function reads(){
 const h=await request(null,'GET','/health');const w=h.json?.workers||{};const nonOk=Object.entries(w).filter(([,x])=>x?.status!=='ok').map(([k])=>k);
 const kc=h.json?.knownContent||{};const pd=(kc.matchers||[]).find(m=>m.provider==='photodna');
 log({step:'health',http:h.status,status:h.json?.status,deployedSha:h.json?.deployedSha,workers:Object.keys(w).length,nonOk,knownContent:kc.state,photodna:pd&&{enabled:pd.enabled,state:pd.state}});
 must(h.status===200&&h.json?.status==='ok'&&h.json?.deployedSha===R&&nonOk.every(k=>k==='essential.account_deletion')&&pd&&pd.enabled===false,'health/known-content check failed');
 const lc=await request(null,'GET','/rora/main/legal/catalog');
 log({step:'legal_catalog',http:lc.status,current:{terms:lc.json?.current?.terms??null,privacy:lc.json?.current?.privacy??null},upcoming:{terms:lc.json?.upcoming?.terms??null,privacy:lc.json?.upcoming?.privacy??null,effectiveDate:lc.json?.upcoming?.effectiveDate??null},activationAllowed:lc.json?.activationAllowed??null});
 must(lc.status===200,'legal catalog read failed');
 const anon=await request(null,'GET',`/verses/feed?verseType=${VT}&mode=media&limit=24`);log({step:'feed_unauthenticated',http:anon.status});must([401,403].includes(anon.status),'unauthenticated feed not refused');
 await session(ACTOR);
 // Feed as account 30: up to 3 pages of 48, the composer's own parameters (mode media, predefined Aesthetic Verse)
 // Correction after the first run (04:15:06Z, ledgered ERROR): the grant's criterion is that no two items share a cover
 // or curation.seedAssetId, i.e. no two DISTINCT posts. The same post repeated at a page boundary (the unchanged feed
 // SQL's strict cursor against now()-decayed scores; the client merges pages by id) is recorded, not counted as two
 // items. Every page must still be free of any repeated id, cover or seedAssetId.
 const byId=new Map();let cursor=null;const pages=[],pageItems=[];
 for(let i=0;i<3;i++){const r=await request(ACTOR,'GET',`/verses/feed?verseType=${VT}&mode=media&limit=48`+(cursor?`&cursor=${encodeURIComponent(cursor)}`:''));
  pages.push({http:r.status,items:Array.isArray(r.json?.items)?r.json.items.length:null,nextCursor:!!r.json?.nextCursor});must(r.status===200&&Array.isArray(r.json?.items),'feed read failed');
  pageItems.push(r.json.items);for(const x of r.json.items)if(!byId.has(String(x.id)))byId.set(String(x.id),x);cursor=r.json.nextCursor;if(!cursor)break;}
 const items=[...byId.values()];
 const official=items.filter(isOfficial);
 const cover=i=>i?.media?.[0]?.url??i?.mediaUrls?.[0]??null;
 const dup=a=>{const s=new Set(),d=new Set();for(const x of a.filter(Boolean)){if(s.has(x))d.add(x);s.add(x);}return d.size;};
 const withinPage=pageItems.map(pg=>dup(pg.map(i=>String(i.id)))+dup(pg.map(cover))+dup(pg.map(i=>i.curation?.seedAssetId))).reduce((a,b)=>a+b,0);
 const boundaryRepeats=pageItems.flat().length-items.length;
 const f={itemsServed:pageItems.flat().length,distinctPosts:items.length,boundaryRepeats,withinPageRepeats:withinPage,pages,officialItems:official.length,
  officialWithCuration:official.filter(i=>i.curation?.contract==='seed_curation_v1').length,
  officialPexels:official.filter(i=>i.curation?.source?.platform==='pexels').length,
  officialCreatorLink:official.filter(i=>http(i.curation?.creator?.url)).length,
  officialLicenseLink:official.filter(i=>http(i.curation?.license?.url)).length,
  officialLabel:official.filter(i=>i.curation?.label==='Curated by Rora').length,
  officialSeedIdMatches:official.filter(i=>i.curation?.seedId==='seed:'+i.curation?.seedAssetId).length,
  officialTopLevelSeedFields:official.filter(i=>['seedAssetId','assetId','contentOrigin','entityType'].some(k=>k in i)).length,
  nonOfficialWithCuration:items.filter(i=>!isOfficial(i)&&i.curation).length,
  seedIds:items.filter(i=>String(i.id).startsWith('seed:')||!/^\d+$/.test(String(i.id))).length,
  duplicateCovers:dup(items.map(cover)),duplicateSeedAssetIds:dup(items.map(i=>i.curation?.seedAssetId))};
 log({step:'feed',account:ACTOR,...f});
 must(f.officialItems>0,'no @rora item in the first pages');
 must(f.officialWithCuration===f.officialItems&&f.officialPexels===f.officialItems&&f.officialCreatorLink===f.officialItems&&f.officialLicenseLink===f.officialItems&&f.officialLabel===f.officialItems&&f.officialSeedIdMatches===f.officialItems,'an @rora item lacks its seed_curation_v1 Pexels credit');
 must(f.officialTopLevelSeedFields===0&&f.nonOfficialWithCuration===0&&f.seedIds===0&&f.withinPageRepeats===0&&f.duplicateCovers===0&&f.duplicateSeedAssetIds===0,'feed identity check failed');
 // Target: an @rora Pexels post account 30 has not liked (never unlike a carried like)
 const candidates=official.filter(i=>i.liked_by_me===false);must(candidates.length,'no unliked @rora Pexels post');
 let target=null;for(const c of candidates.slice(0,5)){const fo=await focus(c.id);log({step:'target_focus',postId:c.id,...fo});
  if(fo.http===200&&String(fo.postId)===String(c.id)&&fo.likedByMe===false&&fo.curation?.contract==='seed_curation_v1'&&Number(fo.author)===OID&&await likeRows(c.id)===0){target={postId:Number(c.id),startLikeCount:fo.likeCount,startCommentCount:fo.commentCount,seedAssetId:fo.curation.seedAssetId};break;}}
 must(target,'no target passed the focus checks');
 const act=await officialActivity();
 const pv=await ro('operator',async q=>({settings:await q(`SELECT count(*)::int n FROM public.verse_user_settings WHERE user_id=$1 AND settings #>> '{privacy,accountPrivate}'='true'`,[OID]),
  legacy:await q(`SELECT count(*)::int n FROM public.verse_sub_accounts WHERE user_id=$1 AND 'true' IN (coalesce(acc_settings #>> '{privacy,accountPrivate}',''),coalesce(acc_settings #>> '{settings,privacy,accountPrivate}',''),coalesce(acc_settings #>> '{verse_settings,privacy,accountPrivate}',''),coalesce(acc_settings #>> '{verseSettings,privacy,accountPrivate}',''))`,[OID])}));
 log({step:'private_account_refusal_readonly',deployedSha:h.json?.deployedSha,officialPrivatePersonas:pv.settings[0].n+pv.legacy[0].n,note:'778 gate test-proven at R (pexelsAsPosts228); no live private seed post exists'});
 must(h.json?.deployedSha===R&&pv.settings[0].n+pv.legacy[0].n===0,'official account has a private persona');
 state.reads={passedAt:new Date().toISOString(),feed:f,target,officialActivityBefore:act};save();
 log({step:'target_selected',...target,officialActivityRows:act});
}
async function like(){
 must(state.reads?.target&&!state.like,'reads first; like already recorded');await session(ACTOR);
 const t=state.reads.target;state.like={attempted:true};save();
 const fo=await focus(t.postId);must(fo.likedByMe===false,'target is already liked; never unlike it');
 const a0=await officialActivity();
 const l1=await request(ACTOR,'POST',`/verses/posts/${t.postId}/like`,{body:{verseType:VT}});
 log({step:'like',postId:t.postId,http:l1.status,liked:l1.json?.payload?.liked??null,likeCount:l1.json?.counts?.likeCount??null,payloadLikeCount:l1.json?.payload?.like_count??null,start:fo.likeCount});
 must(l1.status===200&&l1.json?.payload?.liked===true&&Number(l1.json?.counts?.likeCount)===Number(fo.likeCount)+1,'like failed');
 const rows1=await likeRows(t.postId);
 const l2=await request(ACTOR,'POST',`/verses/posts/${t.postId}/like`,{body:{verseType:VT}});
 log({step:'unlike',postId:t.postId,http:l2.status,liked:l2.json?.payload?.liked??null,likeCount:l2.json?.counts?.likeCount??null,payloadLikeCount:l2.json?.payload?.like_count??null,start:fo.likeCount});
 state.like.reversed=l2.status===200&&l2.json?.payload?.liked===false;save();
 must(state.like.reversed&&Number(l2.json?.counts?.likeCount)===Number(fo.likeCount),'unlike failed or count not back to start');
 const rows2=await likeRows(t.postId);const a1=await officialActivity();const fo2=await focus(t.postId);
 log({step:'like_reversal_verified',postId:t.postId,likeRowsAfterLike:rows1,likeRowsAfterUnlike:rows2,officialActivityBefore:a0,officialActivityAfter:a1,likedByMe:fo2.likedByMe,likeCount:fo2.likeCount});
 must(rows1===1&&rows2===0&&a1===a0&&fo2.likedByMe===false&&Number(fo2.likeCount)===Number(fo.likeCount),'like reversal or no-notification check failed');
 state.like.verified=true;save();
}
async function comment(){
 must(state.like?.verified&&!state.comment,'like first; comment already recorded');await session(ACTOR);
 const t=state.reads.target;state.comment={attempted:true};save();
 const a0=await officialActivity();
 const c=await request(ACTOR,'POST',`/verses/posts/${t.postId}/comments`,{body:{verseType:VT,text:'[sweep-test] release 2.2.8 operator smoke'}});
 const id=c.json?.comment?.id??null;if(id){state.comment.commentId=id;save();}
 log({step:'comment_create',postId:t.postId,http:c.status,commentId:id,counts:c.json?.counts?{likeCount:c.json.counts.likeCount,commentCount:c.json.counts.commentCount}:null,code:c.json?.code??null,error:c.json?.error??null});
 must(c.status===200&&id&&c.json?.counts,'comment create failed');
 const d=await request(ACTOR,'DELETE',`/verses/posts/${t.postId}/comments/${id}?verseType=${VT}`);
 log({step:'comment_delete',postId:t.postId,commentId:id,http:d.status,deleted:d.json?.deleted??null,commentCount:d.json?.counts?.commentCount??null});
 state.comment.deleted=d.status===200&&d.json?.deleted===true;save();must(state.comment.deleted,'author delete failed');
 const rows=await ro('operator',async q=>({n:await q(`SELECT count(*)::int n FROM public.rora_comments WHERE id=$1`,[id])}));const a1=await officialActivity();
 log({step:'comment_reversal_verified',commentId:id,commentRows:rows.n[0].n,officialActivityBefore:a0,officialActivityAfter:a1,commentCountBackToStart:Number(d.json?.counts?.commentCount)===Number(t.startCommentCount)});
 must(a1===a0,'an activity row reached the official account');
 state.comment.verified=true;state.comment.rowsAfter=rows.n[0].n;save();
}
async function board(){
 must(state.comment?.verified&&!state.board,'comment first; board already recorded');await session(ACTOR);
 const t=state.reads.target;
 const list=await request(ACTOR,'GET',`/verses/boards?verseType=${VT}&previewPerBoard=0&limit=80`);
 const own=Array.isArray(list.json?.boards)?list.json.boards:[];log({step:'boards_list',http:list.status,boards:own.length});must(list.status===200,'boards read failed');
 // Only a board the database shows account 30's own Aesthetic persona owns; otherwise a [sweep-test] board is made.
 const mine=(await ro('operator',async q=>({b:await q(`SELECT b.id::text id FROM public.verse_boards b JOIN public.verse_sub_accounts s ON s.id=b.subaccount_id WHERE s.user_id=$1 AND b.verse_type=$2 ORDER BY b.created_at LIMIT 1`,[ACTOR,VT])}))).b;
 log({step:'boards_owned_by_account',account:ACTOR,verseType:VT,boards:mine.length});
 state.board={attempted:true,created:false};save();
 let boardId=mine[0]?.id??null;
 if(!boardId){
  const b=await request(ACTOR,'POST','/verses/boards',{body:{verseType:VT,name:'[sweep-test] release 2.2.8',description:'',isPrivate:true}});
  boardId=b.json?.board?.id??null;if(boardId){state.board.created=true;state.board.boardId=boardId;save();}
  log({step:'board_create',http:b.status,boardId,isPrivate:b.json?.board?.isPrivate??null,error:b.json?.error??null});must(b.status===201&&boardId,'board create failed');
 }else{state.board.boardId=boardId;save();}
 const s=await request(ACTOR,'POST',`/verses/boards/${boardId}/items`,{body:{verseType:VT,postId:t.postId}});
 log({step:'board_save',boardId,postId:t.postId,http:s.status,ok:s.json?.ok??null,added:s.json?.added??null,postSaveCount:s.json?.postSaveCount??null,error:s.json?.error??null});
 state.board.saved=s.status===200&&s.json?.added===true;save();must(state.board.saved,'board save failed');
 const u=await request(ACTOR,'DELETE',`/verses/boards/${boardId}/items/${t.postId}?verseType=${VT}`);
 log({step:'board_unsave',boardId,postId:t.postId,http:u.status,ok:u.json?.ok??null,removed:u.json?.removed??null,postSaveCount:u.json?.postSaveCount??null});
 state.board.unsaved=u.status===200&&u.json?.removed===true;save();must(state.board.unsaved,'board unsave failed');
 if(state.board.created){const d=await request(ACTOR,'DELETE',`/verses/boards/${boardId}?verseType=${VT}`);
  log({step:'board_delete',boardId,http:d.status,ok:d.json?.ok??null});state.board.deleted=d.status===200&&d.json?.ok===true;save();must(state.board.deleted,'board delete failed');}
 const rows=await ro('operator',async q=>({items:await q(`SELECT count(*)::int n FROM public.verse_board_items WHERE board_id=$1::uuid`,[boardId]),boards:await q(`SELECT count(*)::int n FROM public.verse_boards WHERE id=$1::uuid`,[boardId])}));
 log({step:'board_reversal_verified',boardId,itemRows:rows.items[0].n,boardRows:rows.boards[0].n,boardCreatedBySmoke:state.board.created});
 must(rows.items[0].n===0&&(!state.board.created||rows.boards[0].n===0),'board residue');
 state.board.verified=true;save();
}
try{const [cmd]=process.argv.slice(2);
 if(cmd==='reads')await reads();else if(cmd==='like')await like();else if(cmd==='comment')await comment();else if(cmd==='board')await board();else throw Error('invalid smoke command');}
catch(e){log({step:'ERROR',code:e.code??null,message:String(e.message).slice(0,200)});process.exitCode=1;}
finally{for(const [account,s] of sessions){try{await dropSession({sid:s.sid,connectionString:process.env.DATABASE_URL});log({step:'session_dropped',account});}catch(e){log({step:'session_drop_failed',account,code:e.code??null});process.exitCode=1;}}}

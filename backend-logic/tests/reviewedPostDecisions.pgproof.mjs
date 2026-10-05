/** Current-schema clone + real PostgREST/session/CSRF/router; synthetic data only.
 * sg docker -c 'node tests/reviewedPostDecisions.pgproof.mjs --state=/private/proof-state.json'
 * Optional --code=/absolute/backend-logic, --database=modreview_unique,
 * --out=/absolute/receipt.json inspect integrated source without changing it.
 * No production access. Parent owns shared proof infrastructure cleanup.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import pg from "pg";
import { clone, hs256 } from "./helpers/currentSchemaProofDatabase.mjs";

const opts = Object.fromEntries(process.argv.slice(2).map(a => { const i=a.indexOf("="); return [a.slice(2,i),a.slice(i+1)]; }));
assert.ok(opts.state?.startsWith("/"), "private --state required");
const state = JSON.parse(readFileSync(opts.state));
const database = opts.database || "modreview_main_closure";
assert.match(database, /^modreview_[a-z0-9_]{1,30}$/, "use a unique modreview_ clone");
const code = path.resolve(opts.code || fileURLToPath(new URL("..", import.meta.url)));
const codeImport = file => import(pathToFileURL(path.join(code, file)).href);
const prefix = "TRACK_B_2026-10-05_reviewed_post_decisions";
const sql = suffix => readFileSync(path.join(code, `scripts/sql/${prefix}${suffix}.sql`), "utf8");
const docker = (args) => execFileSync("docker",args,{encoding:"utf8",stdio:["pipe","pipe","pipe"]});
const report = { at:new Date().toISOString(), database, migration:prefix, cells:[] };
const out = opts.out ? pathToFileURL(path.resolve(opts.out)) : new URL("../../docs/reports/phase8b-main-closure-moderation-2026-10-05-evidence/reviewed-post-proof.json", import.meta.url);
report.source = { path: code, head: execFileSync("git",["-C",code,"rev-parse","HEAD"],{encoding:"utf8"}).trim() };
let db, restName, proxy, appServer, base, repo;
const clients = [];
const roles = Object.fromEntries(["mod","othermod","admin","root"].map(t => [t,{id:randomUUID(),session:randomUUID(),token:randomBytes(32).toString("hex")} ]));
const csrf = randomBytes(32).toString("hex");
const hash = value => createHash("sha256").update(value).digest("hex");
report.migrationSha256 = hash(sql(""));
report.rollbackSha256 = hash(sql(".rollback"));
const q = (text,params=[]) => db.query(text,params);
const one = async(text,params=[]) => (await q(text,params)).rows[0];
async function cell(name, fn) {
  try { await fn(); report.cells.push({name,pass:true}); process.stdout.write(`PASS ${name}\n`); }
  catch(error) { report.cells.push({name,pass:false,error:error.message}); process.stdout.write(`FAIL ${name}: ${error.message}\n`); }
}
async function request(method,path,body,who="root") {
  const actor = roles[who];
  const r=await fetch(`${base}/p/review-proof${path}`,{method,headers:{"content-type":"application/json",
    ...(actor ? {cookie:`priv_session=${actor.token}; priv_csrf=${csrf}`,"x-priv-csrf-token":csrf} : {})},
    ...(body ? {body:JSON.stringify(body)} : {})});
  return {status:r.status,body:await r.json()};
}
let id=8700000;
async function fixture({visibility="soft_hidden",actor=null}={}) {
  id++;
  await q("INSERT INTO rora_posts(id,user_id,post_type,text_content,visibility,scope,metadata,media) VALUES($1,8700000,'post','review fixture','public','shell','{}','[]')",[id]);
  await q("INSERT INTO moderation_subject_state(subject_type,subject_id,origin_architecture,owner_user_id,visibility_state,decision_state,actioned_by) VALUES('post',$1,'main',8700000,$2,'pending_review',$3)",[String(id),visibility,actor]);
  return id;
}
async function detail(id) {
  const r=await request("GET",`/queue/item/post/${id}`);
  assert.equal(r.status,200,JSON.stringify(r.body)); assert.match(r.body.reviewVersion,/^[0-9a-f]{64}$/);
  return r.body;
}
const act = (id,action,token,who="root",extra={}) => request("POST",`/actions/${action}`,{
  subjectType:"post",subjectId:String(id),expectedReviewVersion:token,...extra},who);
const visible = async id => (await one("SELECT visibility_state FROM moderation_subject_state WHERE subject_type='post' AND subject_id=$1",[String(id)])).visibility_state;
async function client() { const c=new pg.Client({host:state.host,user:"postgres",database}); await c.connect(); clients.push(c); return c; }
async function blockedBy(waiter,blocker) {
  for(let n=0;n<100;n++) {
    const r=await one("SELECT $2::int=ANY(pg_blocking_pids($1)) blocked",[waiter.processID,blocker.processID]);
    if(r.blocked) return;
    await new Promise(resolve=>setTimeout(resolve,10));
  }
  throw Error("expected database lock wait did not occur");
}
const rpcSql="SELECT public.decide_reviewed_post_v1($1,$2,$3,$4,$5,NULL,'{}','{}',NULL,NULL) result";
const rpcArgs=(id,action,token,who="root")=>[id,action,token,roles[who].id,roles[who].session];

try {
  await clone({state:opts.state,template:"current",database});
  db=await client();
  report.before = (await one("SELECT md5(pg_get_functiondef('public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)'::regprocedure)) hash")).hash;
  await cell("migration apply twice, rollback exact original writer, reapply",async()=>{
    await q(sql("")); await q(sql("")); await q(sql(".rollback"));
    assert.equal((await one("SELECT md5(pg_get_functiondef('public.set_post_content_classification_v1(bigint,text,uuid,uuid,text,text[],jsonb)'::regprocedure)) hash")).hash,report.before);
    await q(sql(""));
  });
  await q("INSERT INTO rora(id,username,name,email,password,birth_date) VALUES(8700000,'review-proof','Review fixture','review-proof@example.invalid','synthetic','1990-01-01')");
  for(const [name,actor] of Object.entries(roles)) {
    const tier=name==="othermod"?"mod":name;
    await q("INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier) VALUES($1,$2,'synthetic','synthetic',$3)",[actor.id,`review-proof-${name}`,tier]);
    await q("INSERT INTO privileged_sessions(id,account_id,session_token_hash,tier_at_creation,expires_at) VALUES($1,$2,$3,$4,now()+interval '1 hour')",[actor.session,actor.id,hash(actor.token),tier]);
  }
  const secret=randomBytes(48).toString("base64url");
  const key=hs256({role:"service_role",iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600},secret);
  restName=`${state.network}-${database.replaceAll("_","-")}`;
  try { docker(["rm","-f",restName]); } catch { /* not running */ }
  docker(["run","-d","--name",restName,"--network",state.network,"--label","rora.restore=quarantine","--memory=256m","--cpus=1",
    "-e",`PGRST_DB_URI=postgres://authenticator@${state.host}:5432/${database}`,"-e","PGRST_DB_SCHEMAS=public",
    "-e","PGRST_DB_ANON_ROLE=anon","-e",`PGRST_JWT_SECRET=${secret}`,"postgrest/postgrest:v14.12"]);
  const rest=`http://${JSON.parse(docker(["inspect",restName]))[0].NetworkSettings.Networks[state.network].IPAddress}:3000`;
  for(let n=0;n<80;n++) { try { if((await fetch(rest)).status<500) break; } catch {} await new Promise(r=>setTimeout(r,100)); }
  proxy=http.createServer((req,res)=>{
    const target=new URL(req.url.replace(/^\/rest\/v1/,"")||"/",rest);
    const upstream=http.request(target,{method:req.method,headers:{...req.headers,host:target.host}},answer=>{res.writeHead(answer.statusCode,answer.headers);answer.pipe(res);});
    upstream.on("error",()=>{res.writeHead(502);res.end("{}");});req.pipe(upstream);
  });
  await new Promise(r=>proxy.listen(0,"127.0.0.1",r));
  Object.assign(process.env,{SUPABASE_URL:`http://127.0.0.1:${proxy.address().port}`,SUPABASE_SERVICE_ROLE_KEY:key,
    LOG_LEVEL:"silent",NODE_ENV:"test",PRIV_PORTAL_TOKEN:"review-proof",RORA_MEDIA_REFERENCE_SECRET:randomBytes(32).toString("base64url"),
    RORA_VERIFIER_KEY_ACTIVE:"proof",RORA_VERIFIER_KEY_PROOF:randomBytes(32).toString("base64")});
  for(const name of ["REDIS_URL","RORA_REALTIME_ENABLED","CLOUDFLARE_PURGE_TOKEN","CLOUDFLARE_ZONE_ID","RORA_SAFETY_SYSTEM_ACTOR_ID","GOOGLE_VISION_API_KEY","OPENAI_API_KEY"]) delete process.env[name];
  const express=(await import("express")).default;
  const cookieParser=(await import("cookie-parser")).default;
  const router=(await codeImport("moderationArch/privilege/privilegeRouter.js")).default;
  const {attachPrivPortal}=await codeImport("moderationArch/privilege/privPortalMount.js");
  repo=await codeImport("moderationArch/moderation/repository.js");
  const app=express();app.use(express.json());app.use(cookieParser());
  app.use((req,res,next)=>{req.session={};next();});
  attachPrivPortal(app,{portalBasePath:"/p/review-proof",distDir:"/nonexistent",router});
  appServer=http.createServer(app);await new Promise(r=>appServer.listen(0,"127.0.0.1",r));base=`http://127.0.0.1:${appServer.address().port}`;

  await cell("snapshot runtime grants: service role reads; ordinary roles denied",async()=>{
    const p=await fixture();await detail(p);
    for(const role of ["anon","authenticated"]) {
      await q(`SET ROLE ${role}`);
      try { await assert.rejects(q("SELECT get_post_moderation_review_v1($1)",[p]),/permission denied/); }
      finally { await q("RESET ROLE"); }
    }
    assert.equal((await request("GET",`/queue/item/post/${p}`,undefined,"nobody")).status,401);
    report.grants=(await q("SELECT role,has_function_privilege(role,'public.decide_reviewed_post_v1(bigint,text,text,uuid,uuid,text,text[],jsonb,text,uuid)','EXECUTE') decision,has_function_privilege(role,'public.get_post_moderation_review_v1(bigint)','EXECUTE') snapshot FROM unnest(ARRAY['anon','authenticated','service_role']) role")).rows;
    assert.deepEqual(report.grants,[{role:"anon",decision:false,snapshot:false},{role:"authenticated",decision:false,snapshot:false},{role:"service_role",decision:true,snapshot:true}]);
  });
  await cell("missing precondition, including batch clear, cannot publish",async()=>{
    const p=await fixture(); assert.equal((await act(p,"clear")).status,428);
    const r=await request("POST","/actions/batch",{action:"clear",items:[{subjectType:"post",subjectId:String(p)}]});
    assert.equal(r.body.results[0].status,428);assert.equal(await visible(p),"soft_hidden");
    const token=(await detail(p)).reviewVersion;
    const reviewed=await request("POST","/actions/batch",{action:"clear",reasonCodes:["other"],items:[{subjectType:"post",subjectId:String(p),expectedReviewVersion:token}]});
    assert.equal(reviewed.body.processed,1);assert.equal(await visible(p),"visible");
    assert.deepEqual((await one("SELECT reason_codes FROM moderation_subject_state WHERE subject_id=$1",[String(p)])).reason_codes,["other"]);
  });
  await cell("stale clear after text edit refuses and has no decision audit",async()=>{
    const p=await fixture();const d=await detail(p);
    await q("UPDATE rora_posts SET text_content='unseen text' WHERE id=$1",[p]);
    const r=await act(p,"clear",d.reviewVersion);assert.equal(r.status,409);assert.equal(r.body.code,"review_conflict");
    assert.equal(await visible(p),"soft_hidden");
    assert.equal((await one("SELECT count(*)::int n FROM moderation_events WHERE subject_id=$1",[String(p)])).n,0);
  });
  await cell("metadata, media, classification, visibility and moderation changes invalidate review",async()=>{
    for(const update of ["metadata=jsonb_build_object('reader',jsonb_build_object('title','unseen'))","media='[{\"url\":\"https://example.invalid/new.jpg\"}]'::jsonb","visibility='private'"]) {
      const p=await fixture();const d=await detail(p);await q(`UPDATE rora_posts SET ${update} WHERE id=$1`,[p]);
      assert.equal((await act(p,"clear",d.reviewVersion)).status,409);
    }
    const p=await fixture();const d=await detail(p);assert.equal((await act(p,"classify",d.reviewVersion,"root",{classification:"mature"})).status,200);
    assert.equal((await act(p,"clear",d.reviewVersion)).status,409);
  });
  await cell("current clear is audited against viewed version; same retry is idempotent",async()=>{
    const p=await fixture();const d=await detail(p);const r=await act(p,"clear",d.reviewVersion);assert.equal(r.status,200,JSON.stringify(r.body));
    const retry=await act(p,"clear",d.reviewVersion);assert.equal(retry.status,200);assert.equal(retry.body.replayed,true);
    assert.equal((await act(p,"clear",d.reviewVersion,"admin")).status,409);
    assert.equal((await act(p,"clear",d.reviewVersion,"root",{note:"different request"})).status,409);
    const a=await one("SELECT count(*)::int n,min(payload->>'reviewedVersion') v FROM privilege_audit_log WHERE target_id=$1 AND action_type='content_cleared'",[`post:${p}`]);
    assert.equal(a.n,1);assert.equal(a.v,d.reviewVersion);assert.equal(await visible(p),"visible");
    await q("UPDATE rora_posts SET text_content='later unseen text' WHERE id=$1",[p]);
    assert.equal((await act(p,"clear",d.reviewVersion)).status,409);
  });
  await cell("current restore obeys atomic hierarchy; stale restore after removal refuses",async()=>{
    const p=await fixture({visibility:"removed",actor:roles.mod.id});const d=await detail(p);
    assert.equal((await act(p,"restore",d.reviewVersion,"othermod")).status,403);
    assert.equal((await act(p,"restore",d.reviewVersion,"mod")).status,200);
    const viewed=await detail(p);
    assert.equal((await act(p,"remove",undefined,"root",{reasonCodes:["other"]})).status,200);
    assert.equal((await act(p,"restore",viewed.reviewVersion,"root")).status,409);assert.equal(await visible(p),"removed");
    const x=await fixture({visibility:"removed",actor:roles.root.id});assert.equal((await act(x,"restore",(await detail(x)).reviewVersion,"admin")).status,403);
  });
  await cell("Clear and batch Clear cannot bypass human restore hierarchy",async()=>{
    for(const visibility of ["removed","quarantined","soft_hidden"]) {
      const p=await fixture({visibility,actor:roles.root.id});const token=(await detail(p)).reviewVersion;
      assert.equal((await act(p,"clear",token,"mod")).status,403);
      assert.equal((await act(p,"clear",token,"admin")).status,403);
      const batch=await request("POST","/actions/batch",{action:"clear",items:[{subjectType:"post",subjectId:String(p),expectedReviewVersion:token}]},"mod");
      assert.equal(batch.body.results[0].status,403);assert.equal(await visible(p),visibility);
    }
    const own=await fixture({visibility:"removed",actor:roles.mod.id});assert.equal((await act(own,"clear",(await detail(own)).reviewVersion,"mod")).status,200);
    const lower=await fixture({visibility:"quarantined",actor:roles.mod.id});assert.equal((await act(lower,"clear",(await detail(lower)).reviewVersion,"admin")).status,200);
    const auto=await fixture();assert.equal((await act(auto,"clear",(await detail(auto)).reviewVersion,"mod")).status,200);
  });
  await cell("classification token and lowering authority; retry preserves one audit",async()=>{
    const p=await fixture();let d=await detail(p);
    const r=await act(p,"classify",d.reviewVersion,"mod",{classification:"mature"});assert.equal(r.status,200,JSON.stringify(r.body));
    const repeat=await act(p,"classify",d.reviewVersion,"mod",{classification:"mature"});assert.equal(repeat.status,200);assert.equal(repeat.body.replayed,true);
    assert.equal((await act(p,"classify",d.reviewVersion,"root",{classification:"general"})).status,409);
    d=await detail(p);assert.equal((await act(p,"classify",d.reviewVersion,"mod",{classification:"general"})).status,403);
    assert.equal((await act(p,"classify",d.reviewVersion,"admin",{classification:"general"})).status,200);
    await assert.rejects(q("SELECT set_post_content_classification_v1($1,'general',$2,$3)",[p,roles.root.id,roles.root.session]),/review_precondition_required/);
  });
  await cell("appeal overturn binds same snapshot, rejects stale edit, resolves atomically",async()=>{
    const p=await fixture({visibility:"removed",actor:roles.mod.id});
    const a=await one("INSERT INTO appeal_submissions(appellant_user_id,subject_type,subject_id,original_decision,original_reason_codes,appellant_statement,status) VALUES(8700000,'post',$1,'removed','[]','synthetic appeal','open') RETURNING id",[String(p)]);
    const d=await request("GET",`/appeals/${a.id}`);assert.equal(d.status,200);assert.match(d.body.reviewVersion,/^[0-9a-f]{64}$/);
    await q("UPDATE rora_posts SET text_content='changed appealed content' WHERE id=$1",[p]);
    assert.equal((await request("POST",`/appeals/${a.id}/overturn`,{notes:"review",expectedReviewVersion:d.body.reviewVersion})).status,409);
    assert.equal((await one("SELECT status FROM appeal_submissions WHERE id=$1",[a.id])).status,"open");
    const now=await request("GET",`/appeals/${a.id}`);
    const payload={notes:"review",expectedReviewVersion:now.body.reviewVersion};
    const done=await request("POST",`/appeals/${a.id}/overturn`,payload);assert.equal(done.status,200,JSON.stringify(done.body));
    assert.equal(done.body.appeal.status,"overturned");assert.equal(await visible(p),"visible");
    assert.equal((await request("POST",`/appeals/${a.id}/overturn`,payload)).status,200);
    assert.equal((await one("SELECT count(*)::int n FROM appeal_events WHERE appeal_id=$1 AND event_type='overturned'",[a.id])).n,1);
    let appealAuditCount=0;
    for(let n=0;n<100;n++) {
      appealAuditCount=(await one("SELECT count(*)::int n FROM privilege_audit_log WHERE target_id=$1 AND action_type='appeal_overturned'",[a.id])).n;
      if(appealAuditCount) break;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.equal(appealAuditCount,1,"the router's ancillary appeal audit is not duplicated on replay");
  });
  await cell("edit holds source lock; waiting approval rereads and conflicts after commit",async()=>{
    const p=await fixture();const token=(await detail(p)).reviewVersion;const editor=await client();const approver=await client();
    await editor.query("BEGIN");await editor.query("UPDATE rora_posts SET text_content='concurrent edit' WHERE id=$1",[p]);
    const outcome=approver.query(rpcSql,rpcArgs(p,"clear",token)).then(()=>"accepted",e=>e.message);
    await blockedBy(approver,editor);await editor.query("COMMIT");assert.match(await outcome,/review_conflict/);assert.equal(await visible(p),"soft_hidden");
  });
  await cell("removal holds moderation lock; waiting approval cannot undo removal",async()=>{
    const p=await fixture();const token=(await detail(p)).reviewVersion;const remover=await client();const approver=await client();
    await remover.query("BEGIN");await remover.query("UPDATE moderation_subject_state SET visibility_state='removed',decision_state='actioned',actioned_by=$2 WHERE subject_type='post' AND subject_id=$1",[String(p),roles.root.id]);
    const outcome=approver.query(rpcSql,rpcArgs(p,"clear",token)).then(()=>"accepted",e=>e.message);
    await blockedBy(approver,remover);await remover.query("COMMIT");assert.match(await outcome,/review_conflict/);assert.equal(await visible(p),"removed");
  });
  await cell("approval first does not prevent the following removal",async()=>{
    const p=await fixture();const token=(await detail(p)).reviewVersion;const approver=await client();const remover=await client();
    await approver.query("BEGIN");await approver.query(rpcSql,rpcArgs(p,"clear",token));
    const removed=remover.query("UPDATE moderation_subject_state SET visibility_state='removed',decision_state='actioned',actioned_by=$2 WHERE subject_type='post' AND subject_id=$1",[String(p),roles.root.id]);
    await blockedBy(remover,approver);await approver.query("COMMIT");await removed;assert.equal(await visible(p),"removed");
  });
  await cell("appeal action pending on lock rechecks changed decision author and assignment",async()=>{
    const p=await fixture({visibility:"removed",actor:roles.mod.id});const token=(await detail(p)).reviewVersion;
    const a=await one("INSERT INTO appeal_submissions(appellant_user_id,subject_type,subject_id,original_decision,original_reason_codes,appellant_statement,status) VALUES(8700000,'post',$1,'removed','[]','race fixture','open') RETURNING id",[String(p)]);
    const changer=await client();const approver=await client();await changer.query("BEGIN");
    await changer.query("UPDATE moderation_subject_state SET actioned_by=$2,assigned_to=$2 WHERE subject_type='post' AND subject_id=$1",[String(p),roles.othermod.id]);
    const outcome=approver.query("SELECT decide_reviewed_post_v1($1,'overturn',$2,$3,$4,NULL,'{}','{}',NULL,$5)",[p,token,roles.mod.id,roles.mod.session,a.id]).then(()=>"accepted",e=>e.message);
    await blockedBy(approver,changer);await changer.query("COMMIT");assert.match(await outcome,/review_conflict/);
    assert.equal(await visible(p),"removed");assert.equal((await one("SELECT status FROM appeal_submissions WHERE id=$1",[a.id])).status,"open");
  });
  await cell("approval holds source lock; following edit installs a fresh hold",async()=>{
    const p=await fixture();const token=(await detail(p)).reviewVersion;const approver=await client();const editor=await client();
    await approver.query("BEGIN");await approver.query(rpcSql,rpcArgs(p,"clear",token));
    const gate={hold:true,holdReason:"uncertain_result",reasonCodes:[],checks:{policy:{active:true},hardPolicy:{ran:true},text:{enabled:true,hits:0},media:{required:true}},sourceRevision:"synthetic"};
    const changed=editor.query("UPDATE rora_posts SET text_content='later picture edit',metadata=jsonb_build_object('moderationGate',$2::jsonb) WHERE id=$1",[p,JSON.stringify(gate)]);
    await blockedBy(editor,approver);await approver.query("COMMIT");await changed;assert.equal(await visible(p),"soft_hidden");
    assert.equal((await one("SELECT actioned_by FROM moderation_subject_state WHERE subject_id=$1",[String(p)])).actioned_by,null);
  });
  await cell("delayed automation using previous state cannot override reviewed clear",async()=>{
    const p=await fixture({visibility:"visible"});const d=await detail(p);
    assert.equal((await act(p,"clear",d.reviewVersion)).status,200);
    assert.equal(await repo.updateAutomatedSubjectState("post",String(p),d.modState,{visibility_state:"quarantined",decision_state:"pending_review"}),null);
    assert.equal(await visible(p),"visible");
  });
  await cell("real worker discards provider verdict if reviewed clear arrives during scan",async()=>{
    const p=await fixture();await q("UPDATE rora_posts SET media='[{\"url\":\"https://proof.invalid/new.jpg\",\"type\":\"image\"}]'::jsonb WHERE id=$1",[p]);
    const token=(await detail(p)).reviewVersion;
    await q(`COMMENT ON DATABASE ${database} IS 'edit-gate-disposable'`);
    const python=opts.python || "/home/iamnaym0ri/projects/rora/embed-worker/.venv/bin/python";
    const output=execFileSync(python,[path.resolve(code,"../embed-worker/proofs/publication_edit_gate_pg.py")],{
      encoding:"utf8",env:{PATH:process.env.PATH,HOME:process.env.HOME,PROOF_FIXTURE_MARKER:"edit-gate-disposable",WORKER_ID:"review-proof",
        DATABASE_URL:`postgres://postgres@${state.host}:5432/${database}`,GOOGLE_VISION_API_KEY:"proof-only"},
      input:JSON.stringify({op:"scan",post:p,default:"remove",during:{reviewed:{post:p,action:"clear",version:token,actor:roles.root.id,session:roles.root.session}}})+"\n",
      stdio:["pipe","pipe","pipe"],timeout:30000});
    const answer=output.split("\n").flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}}).find(x=>typeof x.ok==="boolean");
    assert.equal(answer?.ok,true,JSON.stringify(answer));
    assert.ok(JSON.stringify(answer).includes("source_or_decision_changed"),JSON.stringify(answer));assert.equal(await visible(p),"visible");
  });
  await cell("generic repository restore and seed sync cannot release held promoted post",async()=>{
    const p=await fixture();
    await assert.rejects(repo.updateSubjectState("post",String(p),{visibility_state:"visible"}),error=>error.code==="review_precondition_required");
    await assert.rejects(repo.restoreSubject("post",String(p),{actorAccountId:roles.root.id,actorTier:"root"}),error=>error.code==="review_precondition_required");
    const {syncPromotedPostModerationState}=await codeImport("verseArch/seedAssetPromotionService.js");
    await syncPromotedPostModerationState({asset:{id:randomUUID(),status:"processed",moderation_status:"approved",feed_eligible:true},promotedPostId:p,visibilityState:"visible",decisionState:"clean"});
    assert.equal(await visible(p),"soft_hidden");
  });
  await cell("audit failure rolls approval back",async()=>{
    const p=await fixture();const token=(await detail(p)).reviewVersion;
    await q("CREATE FUNCTION public.review_proof_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'proof audit failure'; END $$; CREATE TRIGGER review_proof_fail_audit BEFORE INSERT ON privilege_audit_log FOR EACH ROW EXECUTE FUNCTION public.review_proof_fail_audit()");
    try { assert.equal((await act(p,"clear",token)).status,503);assert.equal(await visible(p),"soft_hidden"); }
    finally { await q("DROP TRIGGER review_proof_fail_audit ON privilege_audit_log; DROP FUNCTION public.review_proof_fail_audit()"); }
  });
} catch(error) {
  report.fatal=error.message;process.stderr.write(`${error.stack}\n`);
} finally {
  if(appServer) await new Promise(r=>appServer.close(r));
  if(proxy) await new Promise(r=>proxy.close(r));
  await Promise.all(clients.map(c=>c.end()));
  if(restName) try {docker(["rm","-f",restName]);} catch {}
  report.passed=report.cells.filter(c=>c.pass).length;report.failed=report.cells.filter(c=>!c.pass).length;
  mkdirSync(new URL(".",out),{recursive:true});writeFileSync(out,JSON.stringify(report,null,2)+"\n");
  process.stdout.write(`${report.passed} passed, ${report.failed} failed${report.fatal?", setup incomplete":""}\n`);
  process.exitCode=report.fatal||report.failed?1:0;
}

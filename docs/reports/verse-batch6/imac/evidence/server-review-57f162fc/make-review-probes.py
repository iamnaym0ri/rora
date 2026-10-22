"""Isolated reviewer probes; exact product source remains untouched."""
from pathlib import Path
import subprocess,sys
r=Path(sys.argv[1]).resolve()
prior=Path(__file__).resolve().parent.parent/'server-review-a52c6cbf'/'make-review-probes.py'
subprocess.run([sys.executable,str(prior),str(r)],check=True)
p=r/'review-probes/reader-review.test.mjs'
s=p.read_text()
s=s.replace('expect(changed.statusCode).toBe(503);','expect(changed.statusCode).toBe(409);')
s=s.replace('expect(changed.body).toMatchObject({ code:"READER_CREATE_STATE_UNKNOWN", retryable:true });','expect(changed.body).toMatchObject({ code:"media_upload_key_conflict", retryable:false, operation:{state:"not_found"} });')
s=s.replace('expect(result.statusCode).toBe(503); expect(result.body.retryable).toBe(true);','expect(result.statusCode).toBe(name === "invalid image bytes" ? 400 : 410); expect(result.body.retryable).toBe(false);\n  expect(result.body.code).toBe(name === "invalid image bytes" ? "invalid_media_bytes" : "media_upload_expired");')
s=s.replace('but handler says retryable 503','keeps typed 409').replace('but converted to retryable 503','keeps its typed permanent outcome').replace('NEW observed defect. These assertions intentionally record current failure,','Original SR6-06 probes, corrected to assert the required outcome,').replace('not the desired fix.', 'against the new implementation.')
s=s.replace('409 -> Reader 503 retryable','409 -> Reader 409 non-retryable').replace('${name} -> Reader 503 retryable','${name} -> Reader ${result.statusCode} non-retryable')
p.write_text(s)
with p.open('a') as f:f.write(r'''
test("reviewer SR6-06: unreadable second receipt check overrides a permanent media refusal", async () => {
  const upload = await import("../backend-logic/shared/mediaUpload.js");
  upload.uploadToBucket.mockImplementationOnce(async () => {
    mocks.failures["client_operation_receipts:select"] = { code:"57014", message:"isolated second-check failure" };
    throw (await import("../backend-logic/shared/mediaErrors.js")).mediaError("invalid_media_bytes");
  });
  const result = await create({ ...work(), idempotencyKey:KEY }, { files:[await stageFile()] });
  expect(result.statusCode).toBe(503);
  expect(result.body).toMatchObject({code:"READER_CREATE_STATE_UNKNOWN",retryable:true});
  expect(result.body.definite).toBeUndefined(); expect(rows()).toHaveLength(0);
});
''')
def sibling(name,extra):
 source=(r/'backend-logic/tests'/name).read_text().replace('"../','"../backend-logic/').replace('"./helpers/','"../backend-logic/tests/helpers/')
 (r/'review-probes'/('extra-'+name)).write_text(source+'\n'+extra)
sibling('verseB6ChannelHistoryAndGrants.test.mjs',r'''
test("reviewer grant scope: private room, absent membership, custom role and foreign hierarchy still deny", async () => {
  const resolve=authority.createChannelHubChatAuthority({model:mocks.model});
  const ask=(channelId,action="write")=>resolve({requestVerseId:1,actorUserId:11,channelId,action,requireChannel:true});
  mocks.state.grants.set("1003:11",{status:"active"});
  await expect(ask(1003)).rejects.toMatchObject({code:"CHAT_TARGET_UNAVAILABLE"});
  mocks.state.grants.set("1004:11",{status:"active"});
  const member=mocks.state.memberships.find(x=>x.user_id===11);
  member.metadata={custom_role:"observer"};
  mocks.state.verses.get(1).governance={roles:[{id:"observer",label:"Observer",capabilities:["verse.resources.view"]}]};
  await expect(ask(1004)).rejects.toMatchObject({code:"CHAT_ROLE_CANNOT_POST"});
  delete member.metadata; member.status="left";
  await expect(ask(1004,"read")).rejects.toMatchObject({code:"CHAT_ACCESS_DENIED"});
  member.status="active"; mocks.state.channels.get(1004).verse_id=2;
  await expect(ask(1004,"read")).rejects.toMatchObject({code:"CHAT_TARGET_UNAVAILABLE"});
});
test("reviewer CH history: 130 identical microsecond timestamps, raw terminal page and newest insertion", async () => {
  seed(130,{at:()=>"2026-10-01T00:00:00.123456+00:00"});
  const first=await read(11,{limit:"50"});
  mocks.state.messages.push({id:uuid(999),room_id:101,channel_id:1001,sender_subaccount_id:111,content:"new",created_at:stamp(10)});
  const second=await read(11,{limit:"50",cursor:first.body.nextCursor});
  const third=await read(11,{limit:"50",cursor:second.body.nextCursor});
  const ids=[first,second,third].flatMap(x=>x.body.messages.map(y=>y.id));
  expect(new Set(ids).size).toBe(130); expect(ids).not.toContain(uuid(999));
  expect(third.body).toMatchObject({hasMore:false,nextCursor:null});
});
''')
sibling('verseB6ShowcaseOwnerDecisions.test.mjs',r'''
test("reviewer public work and wall strip anonymous persona independently; failed reading does too", async () => {
  const sub=h.memory.tables.verse_sub_accounts[0];
  sub.profiledata={displayName:"PRIVATE_PERSONA",bio:"PRIVATE_BIO",links:[{url:"https://private.invalid",label:"PRIVATE_LINK"}],pfp:{resourceId:COVER}};
  h.memory.tables.rora_posts.push(work(501),work(502,{}, {visibility:"members"}),work(503,{}, {visibility:"private"}));
  for(const fail of [false,true]) {
    h.card={anonymous:true,author:{kind:"anonymous",displayName:"quiet harbour"}};h.cardFails=fail;
    const wall=await showcase.getPublicShowcaseWall({slug:"harbour-wall"});
    expect(wall.works.map(w=>w.id)).toEqual(["501"]);
    const detail=await showcase.getPublicShowcaseWork({slug:"harbour-wall",workId:501});
    expect(detail.work.artist.subaccountId).toBeNull();
    expect(JSON.stringify([wall,detail])).not.toMatch(/PRIVATE_PERSONA|PRIVATE_BIO|PRIVATE_LINK|9101|private\.invalid/);
    await expect(showcase.getPublicShowcaseWork({slug:"harbour-wall",workId:502})).rejects.toMatchObject({httpStatus:404});
  }
});
test("reviewer SC-OP: expired receipt, missing row and lost image admission don't insert twice", async () => {
  const create=()=>showcase.createShowcaseWork({verseId:41,userId:OWNER,body:workBody()});
  await create(); const original=receipts()[0].created_at;
  receipts()[0].created_at="2000-01-01T00:00:00.000Z";
  await expect(create()).rejects.toMatchObject({httpStatus:410,code:"SHOWCASE_CREATE_KEY_EXPIRED"});
  receipts()[0].created_at=original;
  const resources=await import("../backend-logic/verseArch/resources/verseResourceService.js");
  resources.validateProfileImageResources.mockResolvedValueOnce({ok:false,httpStatus:404});
  expect((await create()).replayed).toBe(true);
  resources.validateProfileImageResources.mockReset();resources.validateProfileImageResources.mockResolvedValue({ok:true,moderationStatuses:["clean"]});
  rows().length=0;
  await expect(create()).rejects.toMatchObject({httpStatus:410,code:"SHOWCASE_CREATE_COMMITTED_UNAVAILABLE",details:{committed:true}});
  expect(rows()).toHaveLength(0);expect(receipts()).toHaveLength(1);
});
''')
# This is an observed-defect proof, not a passing acceptance test or a live purge.
(r/'review-probes/grant-erasure-review.test.mjs').write_text(r'''
import {expect,test} from "vitest";
import {flattenManifest,assertManifestCoversSchema} from "../backend-logic/roraArch/contracts/accountDeletion.js";
import {readFileSync} from "node:fs";
test("SR6-07 observed: a former owner's grant/revoke ids survive the manifest purge of that owner",()=>{
 const manifest=flattenManifest();
 const fields=manifest.filter(x=>x.table==="verse_chat_channel_grants");
 expect(fields).toEqual([{table:"verse_chat_channel_grants",column:"user_id",disposition:"purge"}]);
 const census=assertManifestCoversSchema([{table:"verse_chat_channel_grants",columns:["user_id","granted_by","revoked_by"]}]);
 expect(census.unclassified).toEqual(["verse_chat_channel_grants.granted_by","verse_chat_channel_grants.revoked_by"]);
 // Ownership was transferred to 99. Member20 still needs this row. Apply the
 // exact per-column manifest semantics of purge_account_database_v2 to former
 // owner10; the parent Verse belongs to99 so its cascade does not remove it.
 let rows=[{verse_id:1,channel_id:1004,user_id:20,granted_by:10,revoked_by:10,status:"revoked"}];
 for(const e of fields){
  if(e.disposition==="purge")rows=rows.filter(x=>x[e.column]!==10);
  if(e.disposition==="anonymise")rows=rows.map(x=>x[e.column]===10?{...x,[e.column]:null}:x);
 }
 expect(rows).toHaveLength(1);expect(rows[0]).toMatchObject({granted_by:10,revoked_by:10});
 const sql=readFileSync(new URL("../backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql",import.meta.url),"utf8");
 expect(sql).toContain("granted_by bigint NOT NULL");expect(sql).toContain("revoked_by bigint");
 process.stdout.write("SR6-07 observed: user_id purge is covered; granted_by and revoked_by unclassified, retained for former owner after transfer. No database purge executed.\n");
});
''')
with (r/'review-probes/extra-verseB6ChannelHistoryAndGrants.test.mjs').open('a') as f:f.write(r'''
test("SR6-08 observed: non-UUID cursor id passes decoder into the query",async()=>{
 const cursor=Buffer.from(JSON.stringify({v:1,t:"2026-10-01T00:00:00.123456+00:00",i:"abc",r:101,c:1001})).toString("base64url");
 mocks.model.getRoomMessagesByRoomId.mockClear();
 const result=await read(11,{cursor});
 expect(result.statusCode).toBe(200); // in-memory query accepts; real id column is UUID
 expect(mocks.model.getRoomMessagesByRoomId).toHaveBeenCalledWith(expect.objectContaining({keyset:{createdAt:"2026-10-01T00:00:00.123456+00:00",id:"abc"}}));
 process.stdout.write("SR6-08 observed: decoder accepts cursor id abc and queries model; production UUID predicate cannot accept it. No PostgreSQL execution claimed.\n");
});
''')
with (r/'review-probes/reader-review.test.mjs').open('a') as f:f.write(r'''
test("SR6-06 observed through actual uploadToBucket too: signature mismatch remains 503",async()=>{
 const actual=await vi.importActual("../backend-logic/shared/mediaUpload.js");
 const mocked=await import("../backend-logic/shared/mediaUpload.js");
 const {supabaseAdmin}=await import("../backend-logic/shared/supabaseAdmin.js");
 const rpc=vi.spyOn(supabaseAdmin,"rpc").mockResolvedValue({data:false,error:null});
 try{
  mocked.uploadToBucket.mockImplementationOnce(actual.uploadToBucket);
  const result=await create({...work(),idempotencyKey:KEY},{files:[{originalname:"bad.png",mimetype:"image/png",buffer:Buffer.from("isolated")} ]});
  expect(result.statusCode).toBe(503);expect(result.body).toMatchObject({code:"READER_CREATE_STATE_UNKNOWN",retryable:true});
  expect(rows()).toHaveLength(0);expect(receipts()).toHaveLength(0);
  expect(rpc).toHaveBeenCalledTimes(1);expect(rpc).toHaveBeenCalledWith("account_is_hidden",{p_user_id:OWNER});
  process.stdout.write("SR6-06 actual uploadToBucket + stagedMediaUpload + byte inspector: signature mismatch ->503retryable; only isolated account-lifecycle RPC read, no stored row/receipt or upload.\n");
 }finally{rpc.mockRestore();}
});
''')

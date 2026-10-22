"""Generate isolated independent re-review probes in an exact archive snapshot.
Usage: python3 make-review-probes.py REVIEW_ROOT
No product source is edited; fixture-generated tests are scratch only.
"""
from pathlib import Path
import sys
r=Path(sys.argv[1]).resolve()
out=r/'review-probes'; out.mkdir(exist_ok=True)
s=(r/'backend-logic/tests/verseB6ReaderCreateReplay.test.mjs').read_text()
s=s.replace('"../', '"../backend-logic/').replace('"./helpers/', '"../backend-logic/tests/helpers/')
s+=r'''
// Independent additions to real-handler/writer fixture. These first two tests
// preserve the ORIGINAL reviewer pause point at verseModel.createVersePost.
test("reviewer original pause at model, retry overtakes, resume: one receipt and work", async () => {
  const model = await import("../backend-logic/verseArch/verseModel.js");
  const original = model.createVersePost;
  let reached, release;
  const arrived = new Promise(r => reached = r), gate = new Promise(r => release = r);
  const spy = vi.spyOn(model, "createVersePost").mockImplementationOnce(async args => {
    reached(); await gate; return original(args);
  });
  try {
    const meta = { ...work(), idempotencyKey: KEY };
    const pending = create(meta); await arrived;
    const retry = await create(meta); release();
    const resumed = await pending;
    expect([retry.statusCode, resumed.statusCode]).toEqual([200, 200]);
    expect(resumed.body.postId).toBe(retry.body.postId);
    expect(rows()).toHaveLength(1); expect(receipts()).toHaveLength(1);
  } finally { release(); spy.mockRestore(); }
});
test("reviewer original canonical state read failure no longer becomes plain success", async () => {
  const repo = await import("../backend-logic/moderationArch/moderation/repository.js");
  const meta = { ...work(), idempotencyKey: KEY };
  const first = await create(meta);
  repo.getSubjectState.mockRejectedValueOnce(new Error("isolated canonical read failure"));
  const retry = await create(meta);
  expect(retry.body).toMatchObject({ postId: first.body.postId, replayed: true, review: { status: "unknown" } });
  expect(rows()).toHaveLength(1);
});
test("reviewer receipt expired or missing committed row does not create again", async () => {
  const meta = { ...work(), idempotencyKey: KEY };
  await create(meta);
  receipts()[0].created_at = "2000-01-01T00:00:00.000Z";
  expect((await create(meta)).body.code).toBe("READER_CREATE_KEY_EXPIRED");
  receipts()[0].created_at = new Date().toISOString();
  rows().length = 0;
  expect((await create(meta)).body).toMatchObject({ code: "READER_CREATE_COMMITTED_UNAVAILABLE", committed: true });
  expect(rows()).toHaveLength(0); expect(receipts()).toHaveLength(1);
});
test("reviewer header-only works; disagreeing alias refuses before insert", async () => {
  const first = await create(work(), { header: KEY });
  expect(first.statusCode).toBe(200);
  expect((await create(work(), { header: KEY })).body).toMatchObject({ replayed: true, postId: first.body.postId });
  expect((await create({ ...work(), idempotencyKey: "11111111-1111-4111-8111-111111111111" }, { header: KEY })).statusCode).toBe(400);
  expect(rows()).toHaveLength(1);
});
// NEW observed defect. These assertions intentionally record current failure,
// not the desired fix. stageMediaUpload is REAL, only storage/provider is local.
const localRegistryRefusal = (message) => ({ storage: { getBucket: async () => ({data:{public:false}}) },
  rpc: async () => ({error: new Error(message)}) });
const stageFile = async (colour = "red") => ({ originalname: "proof.png", mimetype: "image/png",
  buffer: await (await import("sharp")).default({create:{width:2,height:2,channels:3,background:colour}}).png().toBuffer() });

test("SR6-06: racing changed bytes are a permanent stage conflict but handler says retryable 503", async () => {
  const upload = await import("../backend-logic/shared/mediaUpload.js");
  const { stageMediaUpload } = await import("../backend-logic/shared/stagedMediaUpload.js");
  const original = upload.uploadToBucket.getMockImplementation();
  const meta = { ...work(), idempotencyKey: KEY };
  const paused = pauseNextInsert();
  const first = create(meta, { files: [await stageFile()] });
  await paused.arrived;
  try {
    upload.uploadToBucket.mockImplementationOnce(args => stageMediaUpload({ ...args, ownerId: OWNER, bucket: "rora-media" }, localRegistryRefusal("media_upload_key_conflict")));
    const changed = await create(meta, { files: [await stageFile("blue")] });
    expect(changed.statusCode).toBe(503);
    expect(changed.body).toMatchObject({ code:"READER_CREATE_STATE_UNKNOWN", retryable:true });
    paused.release(); const committed = await first;
    expect(committed.statusCode).toBe(200); expect(rows()).toHaveLength(1);
    process.stdout.write("REVIEW SR6-06: stage changed-byte conflict 409 -> Reader 503 retryable; winner still one row\n");
  } finally { paused.release(); upload.uploadToBucket.mockImplementation(original); }
});
for (const [name, fileFactory, registry] of [
  ["invalid image bytes", async () => ({ originalname:"bad.png", mimetype:"image/png", buffer:Buffer.from("isolated") }), "unused"],
  ["expired stage", stageFile, "media_upload_expired"],
]) test(`SR6-06: ${name} is permanent but converted to retryable 503`, async () => {
  const upload = await import("../backend-logic/shared/mediaUpload.js");
  const { stageMediaUpload } = await import("../backend-logic/shared/stagedMediaUpload.js");
  upload.uploadToBucket.mockImplementationOnce(args => stageMediaUpload({ ...args, ownerId:OWNER, bucket:"rora-media" }, localRegistryRefusal(registry)));
  const result = await create({ ...work(), idempotencyKey:KEY }, { files:[await fileFactory()] });
  expect(result.statusCode).toBe(503); expect(result.body.retryable).toBe(true);
  expect(rows()).toHaveLength(0); expect(receipts()).toHaveLength(0);
  process.stdout.write(`REVIEW SR6-06: ${name} -> Reader 503 retryable, no row/receipt\n`);
});
'''
(out/'reader-review.test.mjs').write_text(s)
# Original setup reproduction retained verbatim except corrected true outcomes.
old=Path(__file__).resolve().parent.parent/'server-review-a8c3ee5a'
setup=(old/'make-setup-probe.py').read_text().split("source += r'''",1)[1].split("'''",1)[0]
setup=setup.replace('.toBe(false)', '.toBe(true)').replace('publish-first-work=false, choose-topics=false','publish-first-work=true, choose-topics=true')
base=(r/'backend-logic/tests/verseB6ReaderSetupWiring.test.mjs').read_text().split('describe("L1/L11/SC-1:')[0]
base=base.replace('"../','"../backend-logic/').replace('"./helpers/','"../backend-logic/tests/helpers/')
(out/'setup-review.test.mjs').write_text(base+setup)
# Original failed-read + forced-overlap schedules; no index installed = honest remaining limitation.
mod=(old/'moderation-boundaries.test.mjs').read_text()
mod=mod.replace('expect(retry.ok).toBe(true);','expect(retry).toMatchObject({ ok:false, code:503, error:"report_check_unavailable" });')
mod=mod.replace('expect(memory.tables.verse_moderation_reports).toHaveLength(2);','expect(memory.tables.verse_moderation_reports).toHaveLength(1);',1)
mod=mod.replace('existing report + failed prior read -> second report/action, ok true','existing report + failed prior read ->503; one original report retained')
mod=mod.replace('failed dedup read after a committed first report inserts a duplicate','failed dedup read preserves the committed first report')
# Replay the original forced two-empty-reads schedule with the index model.
indexed=mod[mod.index('test("R2: two overlapping'):]
indexed=indexed.replace('two overlapping same-member/target requests both pass the lookup','same forced overlap with index returns one report')
indexed=indexed.replace('  let lookedUp', r'''  memory = createMemoryTables({verse_moderation_reports:[], verse_moderation_actions:[]}, {triggers:{verse_moderation_reports:(row,tables)=>{
    const open=["open","reviewing","escalated"], cols=["verse_id","reporter_user_id","target_type","channel_id","room_id","message_id","reported_user_id"];
    if(row.reporter_type!=="user" || !open.includes(row.status)) return;
    if(tables.verse_moderation_reports.some(other=>other!==row && other.reporter_type==="user" && open.includes(other.status) && cols.every(k=>(row[k]??null)===(other[k]??null)))) return {code:"23505",message:"isolated open report unique index"};
  }}});
  let lookedUp''')
indexed=indexed.replace('expect(a.report.id).not.toBe(b.report.id);','expect(a.report.id).toBe(b.report.id);')
indexed=indexed.replace('.toHaveLength(2);','.toHaveLength(1);')
indexed=indexed.replace('both lookup empty -> two reports/actions','both lookup empty, index guards insert -> one report/action')
(out/'reports-review.test.mjs').write_text(mod+'\n'+indexed)
print(out)

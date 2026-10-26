from pathlib import Path
r=Path(__file__).resolve().parents[6];e=Path(__file__).resolve().parent;old=e.parent/'server-review-e0854ff5-evidence';s=r/'.b6-builds/server review ca65adb0/backend-logic'
p=(old/'independent-http.test.mjs').read_text()
# Keep the prior partial and revoked tests unchanged. Adapt the admission
# assertion to the published typed 503; the resource is now read from the
# settlement endpoint. Supply the new storage dependency as a local double.
p=p.replace('service.__deps.resolveRecipeInstance = async () => null;', 'service.__deps.resolveRecipeInstance = async () => null;\n  service.__deps.readResourceObject = async () => Buffer.from(PNG);')
p=p.replace('expect(second.body.resource.moderationStatus).toBe("pending");', '''expect(second.status).toBe(503);
     expect(second.body).toMatchObject({code:"MEDIA_ADMISSION_UNAVAILABLE",details:{committed:true,held:true}});
     expect(read.body.operation.resource.moderationStatus).toBe("pending");
     expect(read.body.operation.admission.state).toBe("not_queued");
     expect(read.body.operation.outcome.notApplied).toContain("media_check_queued");
     expect(calls).toBe(2);''')
p=p.replace('expect(other.body.operation.state).toBe("not_found");','expect(other.status).toBe(403); // S2-23 deliberately refuses every member read, without an oracle.')
p+='''
const {readResourceObject}=await import("../shared/resourceStorage.js");
describe("Independent new storage-read adapter",()=>{
 test("returns exact stored bytes and calls only the specified bucket/object",async()=>{
   const seen=[]; const expected=Buffer.from([0,255,19,83,0]);
   const client={storage:{from:(bucket)=>{seen.push(bucket);return {download:async(key)=>{seen.push(key);return {data:new Blob([expected]),error:null};}};}}};
   expect(await readResourceObject({bucket:"fixture-private",objectKey:"exact/object.png"},client)).toEqual(expected);
   expect(seen).toEqual(["fixture-private","exact/object.png"]);
 });
 test.each([['storage error',{data:null,error:{message:'synthetic'}}],['missing data',{data:null,error:null}],['empty data',{data:new Blob([]),error:null}]])("%s refuses with OBJECT_UNREADABLE",async(_label,answer)=>{
   const client={storage:{from:()=>({download:async()=>answer})}};
   await expect(readResourceObject({bucket:"fixture-private",objectKey:"exact/object.png"},client)).rejects.toMatchObject({code:"OBJECT_UNREADABLE"});
 });
 test("missing coordinates refuse before contacting storage",async()=>{
   let calls=0;const client={storage:{from:()=>{calls++;throw new Error('should not run');}}};
   await expect(readResourceObject({bucket:'fixture-private'},client)).rejects.toMatchObject({code:'MISSING_OBJECT'});
   expect(calls).toBe(0);
 });
});
'''
(e/'independent-http.test.mjs').write_text(p);(s/'tests/imacResourceReplay.test.mjs').write_text(p)
# Reuse only migration-preservation checks. Prior image-race check carries;
# the new suite separately exercises the real admission table in P12.
p=(s/'tests/verseB6S2ResourceIntegrityPgProof.mjs').read_text();prior=(old/'independent-pg.mjs').read_text()
start=prior.index('  // Independent migration preservation probe.');end=prior.index('  const cols = (await client.query(',start)
insertion=prior[start:end].replace("-'client_request_hash'", "-'client_request_hash'-'client_requested_placement'").replace('SELECT client_operation_id,client_request_hash FROM', 'SELECT client_operation_id,client_request_hash,client_requested_placement FROM').replace("==='client_operation_id,client_request_hash'", "==='client_operation_id,client_request_hash,client_requested_placement'")
p=p.replace('  await client.query(MIGRATION5);\n  await client.query(MIGRATION5);\n',insertion,1)
start=prior.index('  const beforeRollback=await snapshotRows();');end=prior.index('} catch (err) {\n  check("proof ran to completion"',start)
rollback=prior[start:end].replace("('client_operation_id','client_request_hash')", "('client_operation_id','client_request_hash','client_requested_placement')")
p=p.replace('} catch (err) {\n  check("proof ran to completion"',rollback+'} catch (err) {\n  check("proof ran to completion"',1)
(e/'independent-pg.mjs').write_text(p);(s/'tests/imacResourceOperationPgProof.mjs').write_text(p)

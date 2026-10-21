"""Re-run original reviewer probes against exact d36 source; no product edits."""
from pathlib import Path
import subprocess, sys
r = Path(sys.argv[1]).resolve()
prior = Path(__file__).resolve().parent.parent/'server-review-57f162fc'/'make-review-probes.py'
subprocess.run([sys.executable, str(prior), str(r)], check=True)
p = r/'review-probes/reader-review.test.mjs'
s = p.read_text().replace('SR6-06 observed through actual uploadToBucket too: signature mismatch remains 503', 'SR6-06 original actual uploadToBucket reproduction: signature mismatch is definite 400')
s = s.replace('expect(result.statusCode).toBe(503);expect(result.body).toMatchObject({code:"READER_CREATE_STATE_UNKNOWN",retryable:true});', 'expect(result.statusCode).toBe(400);expect(result.body).toMatchObject({code:"invalid_media_bytes",retryable:false,definite:true,operation:{state:"not_committed"},reason:"content_inspection"});')
s = s.replace('signature mismatch ->503retryable', 'signature mismatch ->400definite')
p.write_text(s)
p = r/'review-probes/extra-verseB6ChannelHistoryAndGrants.test.mjs'
s = p.read_text().replace('SR6-08 observed: non-UUID cursor id passes decoder into the query','SR6-08 original non-UUID cursor reproduction now rejects before query')
s = s.replace('expect(result.statusCode).toBe(200); // in-memory query accepts; real id column is UUID', 'expect(result.statusCode).toBe(400); expect(result.body.code).toBe("CHAT_CURSOR_INVALID");')
s = s.replace('expect(mocks.model.getRoomMessagesByRoomId).toHaveBeenCalledWith(expect.objectContaining({keyset:{createdAt:"2026-10-01T00:00:00.123456+00:00",id:"abc"}}));', 'expect(mocks.model.getRoomMessagesByRoomId).not.toHaveBeenCalled();')
s = s.replace('decoder accepts cursor id abc and queries model; production UUID predicate cannot accept it.', 'decoder refuses cursor id abc before model query.')
s += r'''
test.each(["2026-02-30T00:00:00.123456+00:00", "2026-04-31T00:00:00.123456Z", "0000-01-01T00:00:00.123456Z"])("reviewer cursor malformed calendar %s rejects before read", async (t) => {
 const cursor=Buffer.from(JSON.stringify({v:1,t,i:uuid(1),r:101,c:1001})).toString("base64url");
 mocks.model.getRoomMessagesByRoomId.mockClear();
 const result=await read(11,{cursor});
 process.stdout.write(JSON.stringify({probe:"calendar", input:t, parsed:new Date(t).toISOString(), status:result.statusCode, keyset:mocks.model.getRoomMessagesByRoomId.mock.calls[0]?.[0]?.keyset})+"\n");
 expect(result.statusCode).toBe(400);
 expect(result.body.code).toBe("CHAT_CURSOR_INVALID");
 expect(mocks.model.getRoomMessagesByRoomId).not.toHaveBeenCalled();
});
test.each(["2024-02-29T00:00:00.123456+00:00", "2000-02-29T00:00:00.000001Z", "2026-03-01T00:00:00.999999+05:30"])("reviewer valid calendar %s keeps exact microseconds and offset",async(t)=>{
 const cursor=Buffer.from(JSON.stringify({v:1,t,i:uuid(1),r:101,c:1001})).toString("base64url");
 mocks.model.getRoomMessagesByRoomId.mockClear();
 const result=await read(11,{cursor});
 expect(result.statusCode).toBe(200);
 expect(mocks.model.getRoomMessagesByRoomId).toHaveBeenCalledWith(expect.objectContaining({keyset:{createdAt:t,id:uuid(1)}}));
});
'''
p.write_text(s)
(r/'review-probes/grant-erasure-review.test.mjs').write_text(r'''
import {expect,test} from "vitest";
import {flattenManifest,assertManifestCoversSchema} from "../backend-logic/roraArch/contracts/accountDeletion.js";
import {readFileSync} from "node:fs";
test("SR6-07 original former-owner purge and recipient purge using the actual revised manifest",()=>{
 const fields=flattenManifest().filter(x=>x.table==="verse_chat_channel_grants");
 expect(fields.map(x=>`${x.column}:${x.disposition}`).sort()).toEqual(["granted_by_user_id:anonymise","revoked_by_user_id:anonymise","user_id:purge"]);
 expect(assertManifestCoversSchema([{table:"verse_chat_channel_grants",columns:["user_id","granted_by_user_id","revoked_by_user_id"]}]).ok).toBe(true);
 const apply=(rows,uid)=>fields.reduce((a,e)=>e.disposition==="purge"?a.filter(x=>x[e.column]!==uid):a.map(x=>x[e.column]===uid?{...x,[e.column]:null}:x),rows);
 const rows=[{verse_id:1,channel_id:1004,user_id:20,granted_by_user_id:10,revoked_by_user_id:10,status:"revoked"},
 {verse_id:1,channel_id:1005,user_id:21,granted_by_user_id:10,revoked_by_user_id:null,status:"active"}];
 // Verse transferred to owner99; deletion of former owner10 detaches their
 // actor ids without revoking member21's active grant or restoring member20.
 expect(apply(rows,10)).toEqual(rows.map(x=>({...x,granted_by_user_id:null,revoked_by_user_id:null})));
 expect(apply(rows,20)).toEqual([rows[1]]);
 const sql=readFileSync(new URL("../backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql",import.meta.url),"utf8");
 expect(sql).toContain("granted_by_user_id bigint,");expect(sql).toContain("revoked_by_user_id bigint,");
 const rollback=readFileSync(new URL("../backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.rollback.sql",import.meta.url),"utf8");
 expect(rollback).toContain("DROP TABLE IF EXISTS public.verse_chat_channel_grants;");
 process.stdout.write("SR6-07 revised manifest model: recipient removed, former actor detached, grant status preserved; rollback removes table. PostgreSQL is separately attributed to server receipt.\n");
});
''')

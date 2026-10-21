"""Prepare reviewer-only probes in immutable product snapshots."""
from pathlib import Path
import sys
head,base=map(Path,sys.argv[1:])
for root in [head,base]:
 d=root/'review-probes';d.mkdir(exist_ok=True)
 for name in ['mainBatch4MainMessageAttachments','mainBatch4LookIntoMessageAttachments','verseB6Q10ProfileMediaRefusal']:
  data=(head/f'backend-logic/tests/{name}.test.mjs').read_text()
  data=data.replace("'../","'../backend-logic/").replace('"../','"../backend-logic/')
  data=data.replace("'./helpers/","'../backend-logic/tests/helpers/")
  (d/f'{name}.test.mjs').write_text(data)
 profile=(d/'verseB6Q10ProfileMediaRefusal.test.mjs').read_text().split('test("owner Q10:')[0]
 profile+='''
const badFile = () => ({buffer:Buffer.from("isolated"),mimetype:"image/png",originalname:"bad.png",size:8});
test.each(["pfp","banner","background"])("reviewer Q10 actual refusal in profile slot %s", async slot => {
 const req = request(badFile());req.files={[slot]:[badFile()]};const res=response();
 await updateProfile(req,res);
 expect(res.statusCode).toBe(400);expect(res.body.code).toBe("invalid_media_bytes");
 expect(res.body.reason).toBe("content_inspection");expect(res.headers["retry-after"]).toBeUndefined();
 expect(h.calls).toEqual(["rpc:account_is_hidden"]);expect(h.admissions).toBe(0);expect(h.profileWrites).toBe(0);
 process.stdout.write(JSON.stringify({probe:"profile",slot,status:res.statusCode,body:res.body,calls:h.calls,admissions:h.admissions,writes:h.profileWrites})+"\\n");
});
test.each(["pfp","banner","background"])("reviewer unsupported type remains permanent in slot %s", async slot => {
 const req = request(badFile());req.files={[slot]:[{...badFile(),mimetype:"application/x-isolated-test"}]};const res=response();
 await updateProfile(req,res);expect(res.statusCode).toBe(400);expect(res.body.code).toBe("unsupported_media_type");
 expect(res.headers["retry-after"]).toBeUndefined();expect(h.admissions).toBe(0);expect(h.profileWrites).toBe(0);
});
test.each(["pfp","banner","background"])("reviewer decoder refusal preserved in slot %s", async slot => {
 const buffer=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from("invalidbody")]);
 const req=request(badFile());req.files={[slot]:[{...badFile(),buffer,size:buffer.length}]};const res=response();
 await updateProfile(req,res);expect(res.statusCode).toBe(400);expect(res.body.code).toBe("invalid_media_bytes");
 expect(res.body.reason).toBeUndefined();expect(h.admissions).toBe(0);expect(h.profileWrites).toBe(0);
});
test.each([[null,{},401],[{user:{id:7}},{user:{id:8}},403]])("reviewer profile authority retained %j",async(session,body,status)=>{
 const req=request(badFile());req.session=session;req.body=body;const res=response();
 await updateProfile(req,res);expect(res.statusCode).toBe(status);expect(h.calls).toEqual([]);expect(h.admissions).toBe(0);expect(h.profileWrites).toBe(0);
});
'''
 (d/'profile-review.test.mjs').write_text(profile)

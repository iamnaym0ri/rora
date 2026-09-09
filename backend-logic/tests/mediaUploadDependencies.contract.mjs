// Run in the production image using its installed parsers; loopback fixtures only.
import assert from 'node:assert/strict';
import express from 'express';
import multer from 'multer';
import qs from 'qs';
const app=express();
app.post('/upload',multer({storage:multer.memoryStorage(),limits:{fileSize:32,fields:8}}).single('file'),(req,res)=>res.json({bytes:req.file?.size||0}));
app.use((error,_req,res,_next)=>res.status(400).json({code:error.code||'invalid_multipart'}));
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
const origin='http://127.0.0.1:'+server.address().port;
try{
 const form=new FormData();form.set('file',new Blob(['small fixture']),'fixture.txt');
 const good=await fetch(origin+'/upload',{method:'POST',body:form});assert.equal(good.status,200);assert.equal((await good.json()).bytes,13);
 const large=new FormData();large.set('file',new Blob(['x'.repeat(33)]),'fixture.txt');
 const denied=await fetch(origin+'/upload',{method:'POST',body:large});assert.equal(denied.status,400);assert.equal((await denied.json()).code,'LIMIT_FILE_SIZE');
 const malformed=await fetch(origin+'/upload',{method:'POST',headers:{'Content-Type':'multipart/form-data; boundary=fixture'},body:'--fixture\r\nContent-Disposition: form-data; name="file"; filename="x"\r\n\r\nunclosed'});assert.equal(malformed.status,400);
 const odd=new FormData();odd.set('a[4294967295]','x');odd.set('a[0]','y');
 const result=await fetch(origin+'/upload',{method:'POST',body:odd});assert.ok([200,400].includes(result.status));await result.arrayBuffer();
 const after=new FormData();after.set('file',new Blob(['ok']),'fixture.txt');assert.equal((await fetch(origin+'/upload',{method:'POST',body:after})).status,200);
 assert.deepEqual(qs.parse('a[0]=one&a[1]=two'),{a:['one','two']});
 assert.doesNotThrow(()=>qs.parse('a[constructor][isBuffer]=x&a[0]=1&a[4294967295]=2'));
 assert.equal(Object.prototype.isBuffer,undefined);
 process.stdout.write('PASS production parser checks: normal upload, size limit, malformed multipart, hostile field names/process survival, normal and hostile query parsing\n');
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}

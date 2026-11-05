import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve(process.argv[2]), out=path.resolve(process.argv[3]);
const { imageStreams, decodeImageStream }=await import(pathToFileURL(path.join(root,'mediaArch/knownContent/parts/pdfImageStreams.mjs')));
const { square, buildPdf }=await import(pathToFileURL(path.join(root,'tests/helpers/benignMediaFiles.mjs')));
const jpg=await square({r:20,g:160,b:60});
function make(indirect,drawn=false) {
 return buildPdf([
 '<< /Type /Catalog /Pages 2 0 R >>',
 '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /XObject << /Test 5 0 R >> >> /Contents 4 0 R >>',
 {dict:'<< /Length %LEN% >>',stream:Buffer.from(drawn?'q 80 0 0 80 10 10 cm /Test Do Q':' ')},
 {dict:`<< /Type /XObject /Subtype ${indirect?'6 0 R':'/Image'} /Width 64 /Height 64 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %LEN% >>`,stream:jpg},
 '/Image'
 ]);
}
fs.mkdirSync(out,{recursive:true});
for(const [name,indirect,drawn] of [['direct-unused',false,false],['indirect-unused',true,false],['indirect-drawn',true,true]]){
 const bytes=make(indirect,drawn);fs.writeFileSync(path.join(out,name+'.pdf'),bytes);
 const count=imageStreams(bytes).length;
 assert.equal(count,1);
 assert.deepEqual(decodeImageStream(imageStreams(bytes)[0],{maxPixels:1000000,maxBytes:1000000}).encoded,jpg);
 process.stdout.write(JSON.stringify({name,bytes:bytes.length,embeddedJpeg:true,imageStreams:count,drawn})+'\n');
}

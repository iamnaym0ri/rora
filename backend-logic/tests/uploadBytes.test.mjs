import {test,expect} from 'vitest';import sharp from 'sharp';import {prepareUploadBytes} from '../shared/uploadBytes.js';import {publicAssetDestination,isPublicAddress,fetchPublicAsset} from '../shared/publicAssetFetch.js';import {EventEmitter} from 'node:events';import {PassThrough} from 'node:stream';
const file=(buffer,mimetype='image/png')=>({buffer,mimetype,originalname:'fixture.png'});
test('safe image re-encoding removes GPS/device EXIF, applies orientation and preserves transparency/colour',async()=>{
 const input=await sharp({create:{width:3,height:2,channels:3,background:'#ff0000'}}).withMetadata({orientation:6}).withExifMerge({IFD0:{Make:'DEVICE_SENTINEL'},IFD3:{GPSLatitudeRef:'N',GPSLatitude:'40/1 0/1 0/1',GPSLongitudeRef:'W',GPSLongitude:'75/1 0/1 0/1'}}).jpeg().toBuffer();
 const f=await prepareUploadBytes(file(input,'image/jpeg')),m=await sharp(f.buffer).metadata();expect([m.width,m.height]).toEqual([2,3]);expect(m.exif).toBeUndefined();expect(f.buffer.includes(Buffer.from('DEVICE_SENTINEL'))).toBe(false);expect(f.size).toBe(f.buffer.length);expect(m.icc).toBeTruthy();
 const transparent=await sharp({create:{width:2,height:2,channels:4,background:{r:10,g:20,b:30,alpha:0.5}}}).png().toBuffer();const output=await prepareUploadBytes(file(transparent));expect((await sharp(output.buffer).metadata()).hasAlpha).toBe(true);expect((await sharp(output.buffer).raw().toBuffer())[3]).toBe(128);
});
test('keeps supported animation frames and delays',async()=>{
 const gif=await sharp(Buffer.from([255,0,0,0,255,0]),{raw:{width:1,height:2,channels:3,pageHeight:1}}).gif({delay:[100,200],loop:0}).toBuffer();
 const output=await prepareUploadBytes(file(gif,'image/gif'));const meta=await sharp(output.buffer,{animated:true}).metadata();expect(meta.pages).toBe(2);expect(meta.delay).toEqual([100,200]);
});
test('rejects spoofed/truncated/active/oversized images before any storage stage',async()=>{
 for(const f of [file(Buffer.from('<svg onload="alert(1)"/>')),file(Buffer.from('<svg/>'),'image/svg+xml'),file(Buffer.from([137,80,78,71,13,10,26,10])),file(Buffer.alloc(13*1024*1024))])await expect(prepareUploadBytes(f)).rejects.toBeTruthy();
 const oversized=await sharp({create:{width:9000,height:1,channels:3,background:'white'}}).png().toBuffer();await expect(prepareUploadBytes(file(oversized))).rejects.toMatchObject({code:'invalid_media_bytes'});
 const text=await prepareUploadBytes(file(Buffer.from('ordinary document'),'text/plain'));expect(text.size).toBe(17);
});
test('public import rejects private/mapped/metadata/documentation targets and mixed DNS answers',async()=>{
 for(const ip of ['127.0.0.1','169.254.169.254','10.0.0.1','::1','::ffff:127.0.0.1','fc00::1','fe80::1','100.64.0.1','2002:a00:1::'])expect(isPublicAddress(ip)).toBe(false);
 for(const url of ['file:///etc/passwd','http://user:password@example.test','http://2130706433/','http://[::1]/','http://example.test:6543'])await expect(publicAssetDestination(url)).rejects.toBeTruthy();
 await expect(publicAssetDestination('https://example.test',{lookup:async()=>[{address:'93.184.216.34',family:4},{address:'127.0.0.1',family:4}]})).rejects.toBeTruthy();
});
test('pins the validated DNS answer to the socket and revalidates every redirect',async()=>{
 const sockets=[];let dns=0;
 const request=(url,options,callback)=>{const req=new EventEmitter();req.end=()=>{options.lookup(url.hostname,{},(_error,address)=>sockets.push(address));const response=new PassThrough();response.statusCode=302;response.headers={location:'http://169.254.169.254/latest/meta-data'};callback(response);response.end();req.emit('close');};req.destroy=err=>req.emit('error',err);return req;};
 await expect(fetchPublicAsset('https://fixture.test/image',{lookup:async()=>{dns++;return[{address:'93.184.216.34',family:4}];},request})).rejects.toMatchObject({code:'external_asset_destination_denied'});expect(dns).toBe(1);expect(sockets).toEqual(['93.184.216.34']);
});

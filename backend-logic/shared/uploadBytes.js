import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';import path from 'node:path';
import {inspectAttachmentBytes,__test as signatures} from '../verseArch/channelHub/attachments/attachmentInspection.js';
import {mediaEntry,normalizeMime} from './mediaClasses.js';
const MAX_BYTES=12*1024*1024,prepared=new WeakMap();let active=false;const queue=[];
const invalid=()=>Object.assign(Error('This file could not be safely processed. Use a supported image or attachment.'),{code:'invalid_media_bytes',status:400});
// A MIME type outside the shared media-class table is a type refusal, not a byte failure.
const unsupported=()=>Object.assign(Error("This file type can't be sent."),{code:'unsupported_media_type',status:400});
async function decode(bytes,format){
 if(active){if(queue.length>=4)throw Object.assign(Error('Image processing is busy. Please retry.'),{code:'image_processing_busy',status:503});await new Promise(resolve=>queue.push(resolve));}active=true;
 try{return await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--max-old-space-size=128',fileURLToPath(new URL('./imageUploadWorker.mjs',import.meta.url)),format],{stdio:['pipe','pipe','ignore'],env:{PATH:process.env.PATH,LANG:'C.UTF-8'}});let size=0;const chunks=[];let settled=false;
  const done=(error,buffer)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(buffer);};
  const timer=setTimeout(()=>{child.kill('SIGKILL');done(invalid());},12000);
  child.stdout.on('data',chunk=>{size+=chunk.length;if(size>MAX_BYTES){child.kill('SIGKILL');done(invalid());}else chunks.push(chunk);});
  child.on('error',()=>done(invalid()));child.on('close',code=>done(code===0&&size?null:invalid(),Buffer.concat(chunks)));child.stdin.on('error',()=>{});child.stdin.end(bytes);
 });}finally{const next=queue.shift();if(next)next();else active=false;}
}
function isIsoMedia(bytes){
 let offset=0,ftyp=false,body=false;while(offset+8<=bytes.length){let length=bytes.readUInt32BE(offset),header=8;const type=bytes.toString('ascii',offset+4,offset+8);if(length===1){if(offset+16>bytes.length)return false;const wide=bytes.readBigUInt64BE(offset+8);if(wide>BigInt(bytes.length))return false;length=Number(wide);header=16;}if(length===0)length=bytes.length-offset;if(length<header||offset+length>bytes.length)return false;if(type==='ftyp')ftyp=true;if(['moov','mdat'].includes(type))body=true;offset+=length;}
 return offset===bytes.length&&ftyp&&body;
}
export async function prepareUploadBytes(file){
 if(!Buffer.isBuffer(file?.buffer)||!file.buffer.length)throw invalid();
 if(file.buffer.length>MAX_BYTES)throw Object.assign(Error('Attachment exceeds upload size limit.'),{code:'file_too_large',status:400});
 if(prepared.get(file)===file.buffer)return file;
 // One table (shared/mediaClasses.js) decides which types exist; this function
 // decides whether the bytes really are that type.
 const mime=normalizeMime(file.mimetype);const bytes=file.buffer;const entry=mediaEntry(mime);
 if(!entry)throw unsupported();
 if(mime.startsWith('image/')){
  const format=entry.format;if(!format)throw unsupported();
  // Common Channel Hub signature/name rules, followed by full safe decoding.
  inspectAttachmentBytes({buffer:bytes,claimedMimeType:mime,displayName:'upload.'+(format==='jpeg'?'jpg':format),maxBytes:MAX_BYTES});
  const result=await decode(bytes,format);file.buffer=result;file.originalname=path.parse(path.basename(file.originalname||'upload')).name+'.'+(format==='jpeg'?'jpg':format);
 }else if(['text/plain','text/markdown','text/csv','application/json'].includes(mime)){
  if(!signatures.isSafeText(bytes))throw invalid();if(mime==='application/json'){try{JSON.parse(bytes.toString('utf8'));}catch{throw invalid();}}
 }else if(mime==='application/pdf'){
  if(!signatures.isPdf(bytes)||!bytes.subarray(-1024).includes(Buffer.from('%%EOF')))throw invalid();
 }else if(['video/mp4','video/quicktime'].includes(mime)){if(!isIsoMedia(bytes))throw invalid();}
 else if(mime==='video/webm'){if(bytes.length<12||bytes.readUInt32BE(0)!==0x1a45dfa3||!bytes.subarray(0,4096).includes(Buffer.from('webm')))throw invalid();}
 else if(mime==='audio/wav'){if(bytes.length<44||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE'||bytes.readUInt32LE(4)+8!==bytes.length)throw invalid();}
 else if(mime==='audio/ogg'){if(bytes.length<27||bytes.toString('ascii',0,4)!=='OggS')throw invalid();}
 else if(mime==='audio/mpeg'){if(bytes.length<16||!(bytes.toString('ascii',0,3)==='ID3'||bytes[0]===255&&(bytes[1]&224)===224))throw invalid();}
 else throw invalid();
 file.mimetype=mime;file.size=file.buffer.length;prepared.set(file,file.buffer);return file;
}

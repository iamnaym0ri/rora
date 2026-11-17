import {spawn} from 'node:child_process';import {fileURLToPath} from 'node:url';import path from 'node:path';
import {inspectAttachmentBytes,__test as signatures} from '../verseArch/channelHub/attachments/attachmentInspection.js';
import {mediaEntry,normalizeMime,surfaceAllows} from './mediaClasses.js';
import {uploadByteLimitForProfile,IMAGE_DECODE_INPUT_BUDGET_BYTES} from './uploadByteLimits.js';
import {verifiedProviderGifSource} from './externalMediaImport.js';
const prepared=new WeakMap();let active=false,admittedImageBytes=0;const queue=[];
const invalid=()=>Object.assign(Error('This file could not be safely processed. Use a supported image or attachment.'),{code:'invalid_media_bytes',status:400});
// A MIME type outside the shared media-class table is a type refusal, not a byte failure.
const unsupported=()=>Object.assign(Error("This file type can't be sent."),{code:'unsupported_media_type',status:400});
async function decode(bytes,format,profile,maxBytes,mode='same'){
 if((active&&queue.length>=4)||bytes.length>IMAGE_DECODE_INPUT_BUDGET_BYTES-admittedImageBytes)throw Object.assign(Error('Image processing is busy. Please retry.'),{code:'image_processing_busy',status:503});
 admittedImageBytes+=bytes.length;
 if(active)await new Promise(resolve=>queue.push(resolve));active=true;
 try{return await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,['--max-old-space-size=128',fileURLToPath(new URL('./imageUploadWorker.mjs',import.meta.url)),format,profile,mode],{stdio:['pipe','pipe','ignore'],env:{PATH:process.env.PATH,LANG:'C.UTF-8'}});let size=0,failure=null;const chunks=[];
  // Do not release the decoder slot merely because SIGKILL was requested:
  // wait for close so a timed-out/oversized decoder cannot overlap the next.
  const stop=()=>{failure=invalid();chunks.length=0;child.kill('SIGKILL');};
  const timer=setTimeout(stop,12000);
  child.stdout.on('data',chunk=>{if(failure)return;size+=chunk.length;if(size>maxBytes)stop();else chunks.push(chunk);});
  child.on('error',()=>{failure=invalid();});
  child.on('close',code=>{clearTimeout(timer);if(failure||code!==0||!size)reject(failure||invalid());else resolve(Buffer.concat(chunks));});
  child.stdin.on('error',()=>{});child.stdin.end(bytes);
 });}finally{admittedImageBytes-=bytes.length;const next=queue.shift();if(next)next();else active=false;}
}
function isIsoMedia(bytes){
 let offset=0,ftyp=false,body=false;while(offset+8<=bytes.length){let length=bytes.readUInt32BE(offset),header=8;const type=bytes.toString('ascii',offset+4,offset+8);if(length===1){if(offset+16>bytes.length)return false;const wide=bytes.readBigUInt64BE(offset+8);if(wide>BigInt(bytes.length))return false;length=Number(wide);header=16;}if(length===0)length=bytes.length-offset;if(length<header||offset+length>bytes.length)return false;if(type==='ftyp')ftyp=true;if(['moov','mdat'].includes(type))body=true;offset+=length;}
 return offset===bytes.length&&ftyp&&body;
}
export async function prepareUploadBytes(file){
 return prepareBytes(file,'legacy');
}

// Explicit message-only entry point for per-file staging. Existing upload
// callers keep the legacy limit until their transport/release is ready.
export async function prepareMessageAttachmentBytes(file,{surface}={}){
 if(!['chat','channelHub'].includes(surface)||!surfaceAllows(surface,normalizeMime(file?.mimetype)))throw unsupported();
 return prepareBytes(file,'message');
}

// CHILD-SAFETY-L1 (iMac review PS-SAFE-API-709): every check that does not
// change the bytes, split from the transform, so the known-content check runs
// on the ORIGINAL upload between the two. inspectBytes never writes to `file`.
function inspectBytes(file,profile){
 const maxBytes=uploadByteLimitForProfile(profile);
 if(!Buffer.isBuffer(file?.buffer)||!file.buffer.length)throw invalid();
 if(file.buffer.length>maxBytes)throw Object.assign(Error('Attachment exceeds upload size limit.'),{code:'file_too_large',status:400});
 // One table (shared/mediaClasses.js) decides which types exist; this function
 // decides whether the bytes really are that type.
 const mime=normalizeMime(file.mimetype);const bytes=file.buffer;const entry=mediaEntry(mime);
 if(!entry)throw unsupported();
 if(mime.startsWith('image/')){
  const format=entry.format;if(!format)throw unsupported();
  // Common Channel Hub signature/name rules; full safe decoding follows in prepareBytes.
  inspectAttachmentBytes({buffer:bytes,claimedMimeType:mime,displayName:'upload.'+(format==='jpeg'?'jpg':format),maxBytes:maxBytes});
  return {mime,format,maxBytes};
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
 return {mime,format:null,maxBytes};
}

/** The non-transforming checks only (size, type, signature), on the bytes as uploaded. */
export function inspectUploadBytes(file){
 return inspectBytes(file,'legacy');
}
export function inspectMessageAttachmentBytes(file,{surface}={}){
 if(!['chat','channelHub'].includes(surface)||!surfaceAllows(surface,normalizeMime(file?.mimetype)))throw unsupported();
 return inspectBytes(file,'message');
}

// Release 2.2.19i (owner brief I2): an uploaded ANIMATED GIF is stored as lossless animated WebP. The worker decides
// from the frame count, and keeps today's GIF when the WebP would be larger than the upload. A GIPHY/Tenor picker GIF
// (verified before any byte changes) and a file the server marks `roraKeepFormat` keep their format. The stored type
// and the name's extension follow the bytes that come back.
const isWebpBytes=b=>Buffer.isBuffer(b)&&b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
async function prepareBytes(file,profile){
 const mime=normalizeMime(file?.mimetype);const cached=prepared.get(file);
 if(cached&&cached.buffer===file?.buffer&&cached.mime===mime&&cached.profile===profile){file.mimetype=mime;file.size=file.buffer.length;return file;}
 const {format,maxBytes}=inspectBytes(file,profile);
 let stored=mime;
 if(format){
  const mode=format==='gif'&&file.roraKeepFormat!==true&&!verifiedProviderGifSource(file)?'animated-webp':'same';
  const result=await decode(file.buffer,format,profile,maxBytes,mode);
  const out=format==='gif'&&isWebpBytes(result)?'webp':format;if(out!==format)stored='image/webp';
  file.buffer=result;file.originalname=path.parse(path.basename(file.originalname||'upload')).name+'.'+(out==='jpeg'?'jpg':out);
 }
 file.mimetype=stored;file.size=file.buffer.length;prepared.set(file,{buffer:file.buffer,mime:stored,profile});return file;
}

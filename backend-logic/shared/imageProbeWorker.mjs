// One bounded, disposable metadata reader. No files, no network, no pixels written anywhere.
//
// Release 2.2.19g (brief B5.1): Verse creation checks its three pictures BEFORE it creates anything, and a
// refusal has to say which limit a picture crossed ("The Verse banner has 180 frames ..."). The decoder
// (imageUploadWorker.mjs) can only say "no", so this reads the same header facts it judges by and prints them as
// one JSON line. The judgement itself lives in verseCreationImages.js, against shared/imageLimits.js.
//
// The pixel limit is lifted here on purpose: reading a header to REPORT its size is how an oversized picture
// gets a sentence instead of a bare failure. Nothing here decodes pixel data, the input is capped at the upload
// limit, and the parent kills this process after a few seconds.
import sharp from 'sharp';
import {uploadByteLimitForProfile} from './uploadByteLimits.js';
import {webpEncoding} from './mediaClasses.js';
sharp.cache(false);sharp.concurrency(1);
let size=0;const chunks=[];
try{
 const MAX_BYTES=uploadByteLimitForProfile('legacy');
 for await(const chunk of process.stdin){size+=chunk.length;if(size>MAX_BYTES)throw Error('image_bytes_limit');chunks.push(chunk);}
 const bytes=Buffer.concat(chunks);
 const meta=await sharp(bytes,{animated:true,limitInputPixels:false}).metadata();
 process.stdout.write(JSON.stringify({
  ok:true,
  format:meta.format||null,
  width:Number(meta.width)||0,
  // `height` is every frame stacked for an animated image; `pageHeight` is one frame.
  height:Number(meta.height)||0,
  pageHeight:Number(meta.pageHeight)||null,
  pages:Number(meta.pages)||1,
  channels:Number(meta.channels)||null,
  animatedPng:meta.format==='png'&&bytes.includes(Buffer.from('acTL')),
  // Release 2.2.19j (owner brief J2): a still WebP that is not lossy is re-encoded lossless, which the decoder refuses
  // when its time estimate (imageLimits.js, from the pixels and these bytes) does not fit.
  webpLossless:meta.format==='webp'&&(Number(meta.pages)||1)===1&&webpEncoding(bytes)!=='lossy',
  bytes:bytes.length,
 }));
}catch{process.stdout.write(JSON.stringify({ok:false}));}

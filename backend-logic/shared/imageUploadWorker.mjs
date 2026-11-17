// One bounded disposable decoder process. No files, network, or raw originals.
// Release 2.2.19i (owner brief I2): argv[4] 'animated-webp' stores an ANIMATED GIF as animated WebP, lossless, so
// every frame keeps exactly the pixels the GIF decodes to (the stored copy is what moderation reviews, screens and
// preserves; lossless keeps it at least as faithful as the GIF re-encode was). When the WebP is not clearly smaller
// than the upload (some photo-like GIFs), the GIF re-encode gets up to 3 s of the same 8 and the smaller result is
// stored; a WebP not done within 7 s gives way to the GIF re-encode. A still GIF, and any GIF the caller does not
// mark (the GIPHY/Tenor picker), stays GIF as before.
import sharp from 'sharp';
import {uploadByteLimitForProfile} from './uploadByteLimits.js';
import {IMAGE_MAX_SIDE,IMAGE_MAX_PIXELS,IMAGE_MAX_FRAMES,losslessStillFits} from './imageLimits.js';
import {webpEncoding} from './mediaClasses.js';
sharp.cache(false);sharp.concurrency(1);
const PIXELS=IMAGE_MAX_PIXELS;let size=0;const chunks=[];
try{
 const MAX_BYTES=uploadByteLimitForProfile(process.argv[3]??'legacy'),ANIMATED_WEBP=process.argv[4]==='animated-webp';
 for await(const chunk of process.stdin){size+=chunk.length;if(size>MAX_BYTES)throw Error('image_bytes_limit');chunks.push(chunk);}
 const bytes=Buffer.concat(chunks),format=process.argv[2];
 const image=sharp(bytes,{animated:true,failOn:'warning',limitInputPixels:PIXELS,limitInputChannels:4});
 const meta=await image.metadata(),pages=meta.pages||1;
 if(meta.format!==format||!meta.width||!meta.height||meta.width>IMAGE_MAX_SIDE||(meta.pageHeight||meta.height)>IMAGE_MAX_SIDE||pages>IMAGE_MAX_FRAMES||meta.width*meta.height>PIXELS)throw Error('image_work_limit');
 // Release 2.2.19j (owner brief J2): a still WebP keeps its kind of compression. A lossy one is re-encoded lossy at
 // high quality, as a JPEG still is (a lossless copy of a lossy photo keeps nothing more, and was too slow to finish);
 // a lossless one (or one whose compression can't be read) stays lossless, and one estimated not to finish in time
 // is refused at once (imageLimits.js).
 const webpStill=format==='webp'&&pages===1,webpLossy=webpStill&&webpEncoding(bytes)==='lossy';
 if(webpStill&&!webpLossy&&!losslessStillFits(meta.width,meta.height,bytes.length))throw Error('image_work_limit');
 // APNG must not silently become a still image in libvips builds without APNG.
 if(format==='png'&&bytes.includes(Buffer.from('acTL')))throw Error('animated_png_unsupported_use_gif_or_webp');
 const toWebp=format==='gif'&&ANIMATED_WEBP&&pages>1,started=Date.now();
 let pipeline=image.autoOrient().withIccProfile('srgb').timeout({seconds:toWebp?7:8});
 if(format==='jpeg')pipeline=pipeline.jpeg({quality:92,mozjpeg:false});
 if(format==='png')pipeline=pipeline.png({compressionLevel:6});
 if(format==='webp')pipeline=webpLossy?pipeline.webp({quality:92,alphaQuality:100,effort:2}):pipeline.webp({lossless:true,effort:3});
 if(format==='gif')pipeline=toWebp?pipeline.webp({lossless:true,effort:0}):pipeline.gif({effort:3,reuse:true});
 let output=null;
 try{output=await pipeline.toBuffer();}catch(error){if(!toWebp)throw error;}
 if(toWebp&&(!output||output.length>bytes.length*0.85)){
  const left=8-Math.floor((Date.now()-started)/1000);
  if(left<1){if(!output)throw Error('image_work_limit');}
  else try{
   const gif=await sharp(bytes,{animated:true,failOn:'warning',limitInputPixels:PIXELS,limitInputChannels:4}).autoOrient().withIccProfile('srgb').timeout({seconds:output?Math.min(left,3):left}).gif({effort:3,reuse:true}).toBuffer();
   if(!output||gif.length<output.length)output=gif;
  }catch(error){if(!output)throw error;}
 }
 if(output.length>MAX_BYTES)throw Error('image_output_limit');
 process.stdout.write(output);
}catch{process.exitCode=1;}

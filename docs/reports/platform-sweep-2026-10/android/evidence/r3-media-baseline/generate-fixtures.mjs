// Local browser only: generated geometry/text, never camera/microphone or network.
import { chromium } from '../../../../../../rora-frontend/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir=new URL('../../../../../../output/playwright/sweep-r3-fixtures/',import.meta.url);
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:320,height:240}});
 await page.route('**/*',route=>route.abort());
 const assets=await page.evaluate(async()=>{
  const c=document.createElement('canvas');c.width=320;c.height=240;document.body.append(c);
  const ctx=c.getContext('2d');const draw=x=>{ctx.fillStyle='#103b5c';ctx.fillRect(0,0,320,240);ctx.fillStyle='#ffd147';ctx.fillRect(30+x,45,95,80);ctx.fillStyle='#ffffff';ctx.font='16px sans-serif';ctx.fillText('[sweep-test] r3 shapes',20,195);};
  draw(0);const png=c.toDataURL('image/png').split(',')[1];
  const stream=c.captureStream(10),chunks=[];const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'});
  const finished=new Promise(r=>recorder.onstop=r);recorder.ondataavailable=e=>chunks.push(e.data);recorder.start();
  for(let i=0;i<15;i++){draw(i*4);await new Promise(r=>setTimeout(r,100));}
  recorder.stop();await finished;stream.getTracks().forEach(t=>t.stop());
  const bytes=new Uint8Array(await new Blob(chunks,{type:'video/webm'}).arrayBuffer());
  return {png,webm:btoa(String.fromCharCode(...bytes))};
 });
 const records=[];
 for(const [ext,b64] of Object.entries(assets)){const bytes=Buffer.from(b64,'base64');const name=`sweep-r3-shapes.${ext}`;writeFileSync(new URL(name,dir),bytes);records.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
 await page.setContent('<h1>[sweep-test] r3 geometry</h1><div style="background:#204c70;width:160px;height:120px"></div><p>Benign generated PDF. No personal data.</p>');
 const pdf=await page.pdf({printBackground:true,format:'A5'});writeFileSync(new URL('sweep-r3-shapes.pdf',dir),pdf);
 records.push({name:'sweep-r3-shapes.pdf',bytes:pdf.length,sha256:createHash('sha256').update(pdf).digest('hex')});
 writeFileSync(new URL('fixtures.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),generator:'local Chromium canvas + MediaRecorder VP8; print PDF',records},null,2)+'\n');
 process.stdout.write(JSON.stringify(records)+'\n');
} finally {await browser.close();}

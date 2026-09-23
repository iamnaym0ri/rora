// Local HTTPS / real Chromium / actual production streamer, synthetic bytes
// and access predicate. Not a database, provider or native-device proof.
import assert from 'node:assert/strict';
import http from 'node:http';
import https from 'node:https';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import express from '../../../backend-logic/node_modules/express/index.js';
import { streamStorageObject, sendMediaFailure, StorageStreamError } from '../../../backend-logic/mediaArch/storageObjectStream.js';
const scratch = await mkdtemp(join(tmpdir(), 'rora-p4-'));
let browser, vite, api, upstream;
let bytes = Buffer.from('not-ready');
let allowed = true;
const ranges = [], modes = [], cookies = [];
let origin = '';
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); };
const listen = (server, host) => new Promise(resolve => server.listen(0, host, resolve));
try {
  execFileSync('openssl', ['req','-x509','-newkey','rsa:2048','-nodes','-keyout',join(scratch,'key.pem'),'-out',join(scratch,'cert.pem'),'-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1,IP:127.0.0.2'], { stdio: 'ignore' });
  const tls = { key: await readFile(join(scratch,'key.pem')), cert: await readFile(join(scratch,'cert.pem')) };
  upstream = http.createServer((req, res) => {
    ranges.push(req.headers.range || null);
    if (req.method === 'HEAD') { res.writeHead(200, {'Content-Type':'video/webm','Content-Length':bytes.length}); res.end(); return; }
    const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = m ? Number(m[1]) : 0, end = m?.[2] ? Math.min(Number(m[2]),bytes.length-1) : bytes.length-1;
    if (start >= bytes.length) { res.writeHead(416); res.end(); return; }
    const headers = {'Content-Type':'video/webm','Content-Length':end-start+1,'Accept-Ranges':'bytes'};
    if (m) headers['Content-Range'] = `bytes ${start}-${end}/${bytes.length}`;
    res.writeHead(m ? 206 : 200,headers);
    // Pace the storage fixture so the playback seek must ask for unbuffered
    // bytes instead of merely seeking inside an already downloaded clip.
    let offset = start;
    const timer = setInterval(() => {
      const next = Math.min(offset + 64 * 1024, end + 1);
      res.write(bytes.subarray(offset, next)); offset = next;
      if (offset > end) { clearInterval(timer); res.end(); }
    }, 40);
    res.on('close', () => clearInterval(timer));
  });
  await listen(upstream,'127.0.0.1');
  process.env.SUPABASE_URL = `http://127.0.0.1:${upstream.address().port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-only';
  const app = express();
  app.use((req,res,next) => { if (req.headers.origin === origin) { res.set('Access-Control-Allow-Origin',origin); res.set('Access-Control-Allow-Credentials','true'); } next(); });
  app.get('/media/v1/o/fixture', async (req,res) => {
    modes.push(req.headers['sec-fetch-mode']); cookies.push(req.headers.cookie?.includes('fixture=viewer') === true);
    if (!allowed || !req.headers.cookie?.includes('fixture=viewer')) { res.status(404).end(); return; }
    try { await streamStorageObject({req,res,bucket:'fixture',objectKey:'clip.webm',cacheControl:'private, no-store',beforeResponse:async()=>allowed}); }
    catch (error) { sendMediaFailure(res,error instanceof StorageStreamError ? error : new StorageStreamError('media_upstream_unavailable')); }
  });
  api = https.createServer(tls,app); await listen(api,'127.0.0.2');
  const apiOrigin = `https://127.0.0.2:${api.address().port}`;
  vite = await createServer({ root:resolve('.'), server:{host:'127.0.0.1',port:4188,strictPort:true,https:tls},
    define:{'import.meta.env.VITE_MOBILE_TRIAL':JSON.stringify('1'),'import.meta.env.VITE_BACKEND_URL':JSON.stringify(apiOrigin)}, logLevel:'error' });
  await vite.listen(); origin='https://127.0.0.1:4188';
  browser = await chromium.launch({headless:true});
  const context = await browser.newContext({ignoreHTTPSErrors:true});
  await context.addCookies([{name:'fixture',value:'viewer',url:apiOrigin,httpOnly:true,secure:true,sameSite:'None'}]);
  await context.addInitScript(() => { window.CapacitorCustomPlatform={name:'android'}; });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.setDefaultNavigationTimeout(25000);
  await page.goto(origin);
  const recorded = await page.evaluate(async () => {
    const canvas=document.createElement('canvas'); canvas.width=320; canvas.height=180;
    const ctx=canvas.getContext('2d'); const stream=canvas.captureStream(30);
    const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:12000000});
    const chunks=[]; recorder.ondataavailable=e=>chunks.push(e.data);
    const done=new Promise(r=>recorder.onstop=r); recorder.start();
    const timer=setInterval(()=>{const img=ctx.createImageData(320,180);crypto.getRandomValues(img.data.subarray(0,60000));ctx.putImageData(img,0,0);},30);
    await new Promise(r=>setTimeout(r,3000)); recorder.stop(); await done; clearInterval(timer); stream.getTracks().forEach(t=>t.stop());
    const data=new Uint8Array(await new Blob(chunks).arrayBuffer()); let value='';
    for(let i=0;i<data.length;i+=8192)value+=String.fromCharCode(...data.subarray(i,i+8192));
    return btoa(value);
  });
  await writeFile(join(scratch,'capture.webm'),Buffer.from(recorded,'base64'));
  execFileSync('/home/iamnaym0ri/.cache/ms-playwright/ffmpeg-1011/ffmpeg-linux',['-y','-i',join(scratch,'capture.webm'),'-c:v','copy',join(scratch,'seekable.webm')],{stdio:'ignore'});
  bytes=await readFile(join(scratch,'seekable.webm'));
  await page.goto(`${origin}/tests/fixtures/phase4-device.html`);
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1);
  const playback=await page.locator('video').evaluate(async video=>{await video.play();return {cors:video.crossOrigin,duration:video.duration};});
  check('ProtectedVideo decodes synthetic WebM through credentialed cross-site CORS',playback.cors==='use-credentials' && playback.duration>2);
  const beforeSeek = ranges.length;
  await page.locator('video').evaluate(video=>{video.currentTime=2;});
  await page.waitForFunction(()=>{const v=document.querySelector('video');return v && !v.seeking && v.currentTime>=2;});
  check('seek requests new unbuffered bytes through production Range streamer',ranges.slice(beforeSeek).some(r=>/^bytes=[1-9][0-9]*-/.test(r || '')));
  check('media requests use CORS and retain the HttpOnly fixture session',modes.includes('cors') && cookies.every(Boolean));
  const ranged=await context.request.get(`${apiOrigin}/media/v1/o/fixture`,{headers:{Range:'bytes=40-89'}});
  check('206 has exact Content-Range and byte fidelity',ranged.status()===206 && ranged.headers()['content-range']===`bytes 40-89/${bytes.length}` && Buffer.compare(await ranged.body(),bytes.subarray(40,90))===0);
  const impossible=await context.request.get(`${apiOrigin}/media/v1/o/fixture`,{headers:{Range:`bytes=${bytes.length+1}-`}});
  check('416 carries total length',impossible.status()===416 && impossible.headers()['content-range']===`bytes */${bytes.length}`);
  allowed=false;
  const count=ranges.length;
  check('revoked access refuses subsequent ranges before upstream read',(await context.request.get(`${apiOrigin}/media/v1/o/fixture`,{headers:{Range:'bytes=0-1'}})).status()===404 && ranges.length===count);
  allowed=true;
  await page.getByRole('button',{name:'Interrupt',exact:true}).click();
  check('interruption removes the media source',await page.locator('video').getAttribute('src')===null);
  await page.getByRole('button',{name:'Foreground',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('video')?.readyState>=1);
  await page.getByRole('button',{name:'Change account',exact:true}).click();
  check('account reset removes media source',await page.locator('video').getAttribute('src')===null);
  await page.getByRole('button',{name:'Add Files',exact:true}).click();
  await page.getByRole('dialog',{name:'Choose attachment'}).waitFor();
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Choose files',exact:true}).click();
  await (await chooser).setFiles({name:'picked.png',mimeType:'image/png',buffer:Buffer.from('synthetic-file')});
  check('Main MediaGridPicker receives File through native shared picker',await page.locator('output').textContent()==='picked.png');
  const clientHeader = await page.evaluate(async () => {
    const { default: client } = await import('/src/axios.jsx');
    const old = client.defaults.adapter;
    client.defaults.adapter = async config => ({ status:200, statusText:'OK', headers:{}, config, data:config.headers.get('X-Rora-Client') });
    try { return (await client.get('/fixture')).data; } finally { client.defaults.adapter=old; }
  });
  check('default bundled client declares its actual Android platform and capabilities',clientHeader.includes('platform=android') && clientHeader.includes('caps='));
  await page.getByRole('button',{name:'Add Files',exact:true}).click();
  const lateChooser = page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Choose files',exact:true}).click();
  const selection = await lateChooser;
  await page.getByRole('button',{name:'Change account',exact:true}).click();
  await selection.setFiles({name:'stale.png',mimeType:'image/png',buffer:Buffer.from('stale')});
  check('late picker result cannot attach after account change',await page.locator('output').textContent()==='picked.png');
  const report={checks,fixtureBytes:bytes.length,rangeRequests:ranges.filter(Boolean).length,scope:'Real Chromium / HTTPS / production storageObjectStream; synthetic access and storage, not installed device or live database'};
  await writeFile(resolve('../docs/reports/mobile-construction-phase-04-evidence/browser-transport.json'),JSON.stringify(report,null,2)+'\n');
  process.stdout.write(JSON.stringify(report,null,2)+'\n');
} finally {
  await browser?.close(); await vite?.close();
  for(const server of [api,upstream]) if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}
  await rm(scratch,{recursive:true,force:true});
}

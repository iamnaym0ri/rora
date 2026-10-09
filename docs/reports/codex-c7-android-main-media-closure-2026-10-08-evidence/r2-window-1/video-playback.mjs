import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { Device, adb, sleep } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const file=process.argv[2]; assert.ok(file&&!existsSync(file));
process.env.ANDROID_SERIAL='R5GL54K932P';
const out={startedAtUtc:new Date().toISOString(),R:'1605270d40847ee95a9d9c869b7c0fa3496cd683',revision:2,build:'pr-12',messageId:323,threadId:210,samples:[]};
const dev=new Device(out), V='document.querySelector(\'[data-message-id="323"] video\')';
const info=()=>dev.ev(`(()=>{const v=${V};return v?{state:v.getAttribute('data-media-state'),readyState:v.readyState,paused:v.paused,time:v.currentTime,duration:Number.isFinite(v.duration)?v.duration:null,width:v.videoWidth,height:v.videoHeight,error:v.error?.code||null}:null})()`);
try {
  assert.equal(adb('forward','--list').trim(),''); await dev.connect();
  assert.equal(await dev.ev('document.hidden'),false);
  assert.ok(await dev.ev(`Boolean(${V})`));
  await dev.ev(`${V}.scrollIntoView({block:'center'})`); await sleep(350);
  out.before=await info();
  const p=await dev.ev(`(()=>{const r=${V}.getBoundingClientRect();return{x:Math.round((r.x+r.width/2)*devicePixelRatio),y:Math.round((r.y+r.height/2)*devicePixelRatio)}})()`);
  out.playTapAtUtc=new Date().toISOString(); adb('shell','input','tap',String(p.x),String(p.y)); await sleep(600);
  if((await info()).paused){adb('shell','input','tap',String(p.x),String(p.y));await sleep(600);}
  for(let i=0;i<7;i++){out.samples.push({atUtc:new Date().toISOString(),...await info()});await sleep(400);}
  assert.ok(out.samples.some((x,i,a)=>i>0&&!x.paused&&x.time>a[i-1].time+0.1));
  assert.ok(out.samples.every(x=>x.width>0&&x.height>0&&!x.error));
  out.seek=await dev.ev(`(async()=>{const v=${V};v.pause();const target=v.duration*0.6;const result=await new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);resolve({event:'seeked',target,actual:v.currentTime})};v.addEventListener('seeked',done,{once:true});timer=setTimeout(()=>{v.removeEventListener('seeked',done);resolve({event:'timeout',target,actual:v.currentTime})},5000);v.currentTime=target});return result})()`);
  assert.equal(out.seek.event,'seeked');assert.ok(Math.abs(out.seek.actual-out.seek.target)<0.2);
  out.after=await info();out.result='PASS';
} catch(error){out.result='INCOMPLETE_OR_FAIL';out.error=String(error.message).slice(0,250);process.exitCode=1;}
finally {try{await dev.ev(`${V}?.pause()`);}catch{}out.network=dev.net.map(({t,...r})=>r);dev.close();adb('forward','--remove','tcp:9222');out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');}
process.stdout.write(JSON.stringify(out)+'\n');

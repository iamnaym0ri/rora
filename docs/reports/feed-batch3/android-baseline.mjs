import assert from 'node:assert/strict';
import {writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Device,adb,sleep,topActivity} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import {tap,snapshot} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';
const file=process.argv[2];assert.ok(file&&!existsSync(file));
const out={atUtc:new Date().toISOString(),R:'718d27d625d889d4d29ff77396d7c0a43f892605',mutations:[]},d=new Device(out);
const wait=async expr=>assert.ok(await d.until(expr,10000),expr);
const geometry=selector=>d.ev(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});if(!n)return null;const s=getComputedStyle(n);return {rect:n.getBoundingClientRect().toJSON(),padding:[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft],border:[s.borderTopWidth,s.borderBottomWidth],font:s.font,fontFamily:s.fontFamily,fontSize:s.fontSize,lineHeight:s.lineHeight,transform:s.transform,overflow:s.overflowY,scrollHeight:n.scrollHeight,clientHeight:n.clientHeight,scrollTop:n.scrollTop}})()`);
const caret=()=>d.ev(`(()=>{const n=document.querySelector('.main-comments-input-row textarea'),s=getComputedStyle(n);return {rect:n.getBoundingClientRect().toJSON(),valueLength:n.value.length,selection:[n.selectionStart,n.selectionEnd,n.selectionDirection],focused:n===document.activeElement,font:s.font,fontFamily:s.fontFamily,fontSize:s.fontSize,lineHeight:s.lineHeight,padding:[s.paddingTop,s.paddingBottom],height:s.height,minHeight:s.minHeight,boxSizing:s.boxSizing,transform:s.transform,fontStatus:document.fonts.status,fontsReady:document.fonts.check(s.font),sheetTransform:getComputedStyle(n.closest('.main-comments-sheet')).transform,vv:{height:visualViewport.height,offsetTop:visualViewport.offsetTop},keyboard:window.__roraKeyboardCover||0}})()`);
try{
  assert.match(topActivity()||'',/com\.sec\.android\.app\.launcher/,'Do not interrupt active owner use');
  assert.equal(adb('forward','--list').trim(),'');
  adb('shell','am','start','-n','com.rorasocial.app/com.rorasocial.trial.MainActivity');await d.connect();
  await wait(`document.querySelector('.main-shell-root')`);
  assert.equal(await d.ev(`[...document.scripts].find(s=>s.type==='module'&&s.src.includes('/assets/'))?.getAttribute('src')`),'/assets/index-C01LpIeq.js');
  out.before=await snapshot(d);out.before.route=out.before.route.replace(/\/profile\/[^/]+/,'/profile/<account>');assert.equal(out.before.actions,0);
  d.s.on(({method,params})=>{if(method==='Network.requestWillBeSent'){const q=params.request,u=new URL(q.url);if(u.hostname==='api.rorasocial.com'&&['POST','PATCH','PUT','DELETE'].includes(q.method))out.mutations.push({method:q.method,path:u.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/,'$1<operation>')});}});
  if(await d.ev(`location.pathname!=='/main/feed'`)){await tap(d,`document.querySelector('.main-mobile-dock button[aria-label="Feed"]')`);await wait(`location.pathname==='/main/feed'`);}
  await tap(d,`document.querySelector('button[aria-label="Open Search users"]')`);await wait(`document.querySelector('.main-mobile-search-sheet')?.contains(document.activeElement)`);await sleep(400);
  out.search={sheet:await geometry('.main-mobile-search-sheet'),body:await geometry('.main-mobile-search-sheet .main-mobile-sheet-body'),handle:await geometry('.main-mobile-search-sheet .main-mobile-sheet-handle'),bar:await geometry('.main-mobile-search-sheet .main-mobile-sheet-handle span')};
  await tap(d,`document.querySelector('.main-mobile-search-sheet button[aria-label="Close"]')`);await wait(`!document.querySelector('.main-mobile-search-sheet')`);
  await tap(d,`document.querySelector('.main-mobile-inbox-btn')`);await wait(`document.querySelector('.main-inbox-overlay.is-visible')`);await sleep(400);
  out.inbox={sheet:await geometry('.main-inbox-overlay'),body:await geometry('.main-inbox-surface'),handle:await geometry('.main-inbox-mobile-swipe-handle'),bar:await geometry('.main-inbox-mobile-swipe-handle span')};
  await tap(d,`document.querySelector('.main-inbox-overlay button[aria-label="Close inbox"]:not(.main-inbox-mobile-swipe-handle)')`);await wait(`!document.querySelector('.main-inbox-overlay')`);
  await tap(d,`[...document.querySelectorAll('button[aria-label]')].find(b=>/^[1-9][0-9]* comments?$/.test(b.getAttribute('aria-label')))` ,{scroll:true});
  await wait(`document.querySelector('.main-comments-input-row textarea')`);await sleep(450);out.caretBefore=await caret();
  await tap(d,`document.querySelector('.main-comments-input-row textarea')`);out.caretFocus=await caret();
  await wait(`(window.__roraKeyboardCover||0)>80`);out.caretKeyboard=await caret();
  mkdirSync('C:/rw/c7-artifacts/feed3-private',{recursive:true});
  const png=execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe',['-s','R5GL54K932P','exec-out','screencap','-p'],{timeout:10000});
  writeFileSync('C:/rw/c7-artifacts/feed3-private/initial-caret.png',png);out.privateScreenshotCaptured=true;
  await tap(d,`document.querySelector('.main-comments-sheet button[aria-label="Close"]')`);await wait(`!document.querySelector('.main-comments-sheet')`);
  out.after=await snapshot(d);assert.deepEqual(out.before.drafts,out.after.drafts);assert.equal(out.after.actions,0);
  assert.ok(out.mutations.every(r=>['/rora/main/presence/heartbeat','/rora/realtime/v1/subscriptions','/rora/main/pullUser'].includes(r.path)||r.path.includes('/push/')));
  out.result='OBSERVED';
}catch(error){out.error=String(error);process.exitCode=1;}
finally{
  if(d.s){try{out.cleanup=await d.ev(`({inert:document.querySelectorAll('[inert]').length,bodyOverflow:document.body.style.overflow,keyboard:window.__roraKeyboardCover||0,dialogs:document.querySelectorAll('[aria-modal=true]').length})`);}catch{}}
  d.close();adb('forward','--remove','tcp:9222');adb('shell','input','keyevent','3');out.returnedHome=true;out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify(out)+'\n');
}

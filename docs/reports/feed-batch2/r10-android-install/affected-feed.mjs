import assert from 'node:assert/strict';
import {writeFileSync,existsSync,readFileSync} from 'node:fs';
import {Device,adb,sleep} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
import {tap,snapshot} from 'file:///C:/Users/Joshua/projects/rora-android-testing/docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/common.mjs';
const file=process.argv[2], mode=process.argv[3]; assert.ok(file&&!existsSync(file));
const out={atUtc:new Date().toISOString(),R:'661e7e18fcdbefe510989743f874a9d2d2e8748c',mode,checks:{},mutations:[],errors:[],limitations:[]};
const d=new Device(out);
const wait=async x=>assert.ok(await d.until(x,8000),x);
const swipe=async(selector,delta)=>{
  const p=await d.ev(`(()=>{const n=document.querySelector(${JSON.stringify(selector)}),r=n?.getBoundingClientRect();if(!r?.width||!r.height)return null;const x=r.x+r.width/2,y=r.y+r.height/2;return {x:Math.round(x*devicePixelRatio),y:Math.round(y*devicePixelRatio),end:Math.round(Math.max(40,Math.min(innerHeight-(window.__roraKeyboardCover||0)-40,y+${delta}))*devicePixelRatio),hit:n.contains(document.elementFromPoint(x,y))};})()`);
  assert.ok(p?.hit,'Native swipe target must be visible and unobstructed');
  const duration=Math.abs(p.end-p.y)<72*2.8125&&delta<0?'110':'360';
  adb('shell','input','swipe',String(p.x),String(p.y),String(p.x),String(p.end),duration);await sleep(500);
};
const measure=selector=>d.ev(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});if(!n)return null;const s=getComputedStyle(n),r=n.getBoundingClientRect();return {rect:r.toJSON(),paddingBottom:s.paddingBottom,font:s.fontFamily,fontSize:s.fontSize,overflowY:s.overflowY,top:n.scrollTop,total:n.scrollHeight,client:n.clientHeight,expanded:n.dataset.sheetExpanded,connected:n.isConnected}})()`);
const commentState=()=>d.ev(`(()=>{const n=document.querySelector('.main-comments-sheet'),body=n?.querySelector('.main-mobile-sheet-body'),footer=n?.querySelector('footer'),input=n?.querySelector('textarea'),name=n?.querySelector('.main-verse-name'),rows=[...n?.querySelectorAll('.main-media-comment-item,.rd-comment,.sw-cmt')||[]];const style=x=>x?{font:getComputedStyle(x).fontFamily,size:getComputedStyle(x).fontSize,weight:getComputedStyle(x).fontWeight}:null;return {sheet:n?.getBoundingClientRect().toJSON(),body:body?.getBoundingClientRect().toJSON(),footer:footer?.getBoundingClientRect().toJSON(),footerPadding:footer?getComputedStyle(footer).paddingBottom:null,input:input?.getBoundingClientRect().toJSON(),draftLength:input?.value.length,expanded:n?.dataset.sheetExpanded,scrollTop:body?.scrollTop,cover:window.__roraKeyboardCover||0,vv:{height:visualViewport.height,offsetTop:visualViewport.offsetTop},innerHeight,title:style(name),suffix:n?.querySelector('.main-comments-title-suffix')?.textContent,rows:rows.map(r=>({rect:r.getBoundingClientRect().toJSON(),body:style(r.querySelector('.main-media-comment-text,.rd-comment-text')),author:style(r.querySelector('.main-media-comment-author-link,.rd-comment-author')),images:[...r.querySelectorAll('img')].map(i=>({loaded:i.complete&&i.naturalWidth>0,width:i.getBoundingClientRect().width,height:i.getBoundingClientRect().height,srcPresent:!!i.getAttribute('src')}))})),errors:n?.querySelectorAll('[role=alert]').length};})()`);
try{
  assert.equal(adb('forward','--list').trim(),'');await d.connect();await d.s.send('Runtime.enable');
  d.s.on(e=>{if(e.method==='Runtime.exceptionThrown')out.errors.push(e.params.exceptionDetails.text);if(e.method==='Network.requestWillBeSent'){const q=e.params.request,u=new URL(q.url);if(u.hostname==='api.rorasocial.com'&&['POST','PUT','PATCH','DELETE'].includes(q.method))out.mutations.push({method:q.method,path:u.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/,'$1<operation>')});}});
  out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.route,'/main/feed');
  if(mode==='grips'||mode==='inbox'){
    if(mode==='grips'){
    await tap(d,`document.querySelector('button[aria-label="Open Search users"]')`);await wait(`document.querySelector('.main-mobile-search-sheet')`);await sleep(600);
    out.checks.search=await measure('.main-mobile-search-sheet .main-mobile-sheet-handle');
    await swipe('.main-mobile-search-sheet .main-mobile-sheet-body',-75);
    assert.ok(await d.ev(`!!document.querySelector('.main-mobile-search-sheet')`));out.checks.resultAreaDidNotDismiss=true;
    await swipe('.main-mobile-search-sheet .main-mobile-sheet-handle',-150);await wait(`!document.querySelector('.main-mobile-search-sheet')`);
    out.checks.searchDismissed=true;
    }else out.checks.search=JSON.parse(readFileSync(new URL('grips.json',import.meta.url))).checks.search;
    await tap(d,`document.querySelector('.main-mobile-inbox-btn')`);await wait(`document.querySelector('.main-inbox-overlay')`);await sleep(400);
    out.checks.inbox=await measure('.main-inbox-mobile-swipe-handle');
    out.checks.inboxIsolation=await d.ev(`({role:document.querySelector('.main-inbox-overlay')?.getAttribute('role'),modal:document.querySelector('.main-inbox-overlay')?.getAttribute('aria-modal'),inert:document.querySelectorAll('[inert]').length,focus:document.querySelector('.main-inbox-overlay')?.contains(document.activeElement)})`);
    assert.ok(out.checks.inboxIsolation.inert>0&&out.checks.inboxIsolation.focus);
    assert.equal(out.checks.search.rect.width,out.checks.inbox.rect.width);assert.equal(out.checks.search.rect.height,out.checks.inbox.rect.height);
    await swipe('.main-inbox-mobile-swipe-handle',-150);await wait(`!document.querySelector('.main-inbox-overlay')`);out.checks.inboxDismissed=true;
  } else if(mode==='comments'||mode==='comments-resume'){
    if(mode==='comments'){
    await tap(d,`document.querySelector('button[aria-label="2 comments"]')`,{scroll:true});await wait(`document.querySelector('.main-comments-sheet')`);await sleep(1000);
    out.checks.initial=await commentState();assert.equal(out.checks.initial.expanded,'false');
    await tap(d,`document.querySelector('.main-comments-sheet textarea')`);await sleep(900);
    out.checks.keyboard=await commentState();assert.ok(out.checks.keyboard.cover>0,'Real keyboard must be visible');
    }else{out.checks.initial=JSON.parse(readFileSync(new URL('comments.json',import.meta.url))).checks.initial;out.checks.keyboard=await commentState();}
    await swipe('.main-comments-sheet .main-mobile-sheet-handle',-160);await wait(`document.querySelector('.main-comments-sheet')?.dataset.sheetExpanded==='true'`);
    out.checks.full=await commentState();assert.ok(out.checks.full.sheet.height>out.checks.keyboard.sheet.height);
    await swipe('.main-comments-sheet .main-mobile-sheet-body',-70);
    assert.equal(await d.ev(`document.querySelector('.main-comments-sheet')?.dataset.sheetExpanded`),'true');out.checks.contentSwipeKeptDetent=true;
    await swipe('.main-comments-sheet .main-mobile-sheet-handle',150);await wait(`document.querySelector('.main-comments-sheet')?.dataset.sheetExpanded==='false'`);
    out.checks.collapsed=await commentState();assert.equal(out.checks.collapsed.draftLength,out.checks.initial.draftLength);
    await swipe('.main-comments-sheet .main-mobile-sheet-handle',150);await wait(`!document.querySelector('.main-comments-sheet')`);out.checks.dismissed=true;
    out.limitations.push('Existing Aesthetic rows only; no live submissions, retries or Cancel. Reader/Showcase native fixtures absent from bounded loaded feed.');
  }else throw Error('Unknown bounded observation mode');
  out.cleanup=await d.ev(`({inert:document.querySelectorAll('[inert]').length,bodyOverflow:document.body.style.overflow,htmlOverflow:document.documentElement.style.overflow,cover:window.__roraKeyboardCover||0,focus:document.activeElement?.getAttribute('aria-label'),sheet:!!document.querySelector('.main-comments-sheet,.main-mobile-search-sheet,.main-inbox-overlay')})`);
  assert.equal(out.cleanup.inert,0);assert.equal(out.cleanup.sheet,false);out.after=await snapshot(d);assert.deepEqual(out.before.drafts,out.after.drafts);assert.equal(out.after.actions,0);assert.deepEqual(out.errors,[]);
  assert.ok(out.mutations.every(r=>['/rora/main/pullUser','/rora/main/presence/heartbeat','/rora/realtime/v1/subscriptions'].includes(r.path)||r.path.includes('/push/')),'Unexpected social mutation');
  out.result='PASS_OBSERVED_WITH_LIMITS';
}catch(e){out.result='FAIL_OR_INCOMPLETE';out.error=String(e);process.exitCode=1;}
finally{d.close();adb('forward','--remove','tcp:9222');out.forwardList=adb('forward','--list').trim();out.finishedAtUtc=new Date().toISOString();writeFileSync(file,JSON.stringify(out,null,2)+'\n');process.stdout.write(JSON.stringify({result:out.result,error:out.error,checks:out.checks,cleanup:out.cleanup,mutations:out.mutations})+'\n');}

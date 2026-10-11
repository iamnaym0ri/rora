import { connect, finish, snapshot, assert, adb, sleep, R, C, frontendTree } from './common.mjs';
const [mode,filename]=process.argv.slice(2);
assert.ok(['vertical-end','next','previous','dismiss'].includes(mode)&&filename);
const out={atUtc:new Date().toISOString(),case:'R5-INBOX-GESTURES',build:'pr-15',revision:5,R,C,frontendTree,mode,method:'ADB coordinate swipe on the physical A16; owner gesture confirmation pending',gestures:[]};let d;
const sample=`(()=>{const list=document.querySelector('.main-inbox-overlay.is-visible .main-inbox-list'),r=list?.getBoundingClientRect(),last=list?.querySelector('.main-inbox-row:last-child');const rows=[...(list?.querySelectorAll('.main-inbox-row')||[])],end=rows.at(-1),footer=end?.querySelector('.main-inbox-row-footer')?.getBoundingClientRect();return{open:!!list,panel:list?.getAttribute('aria-labelledby'),scrollTop:list?.scrollTop,clientHeight:list?.clientHeight,scrollHeight:list?.scrollHeight,rows:rows.length,rect:r?.toJSON(),dpr:devicePixelRatio,lastFooter:footer?.toJSON(),lastFooterVisible:!!r&&!!footer&&footer.top>=r.top&&footer.bottom<=r.bottom+.5,route:location.pathname}})()`;
try {
 d=await connect(out);out.before=await d.ev(sample);assert.equal(out.before.open,true);
 for(let i=0;i<(mode==='vertical-end'?9:1);i++) {
  const s=await d.ev(sample);if(mode==='vertical-end'&&s.scrollHeight-s.clientHeight-s.scrollTop<=2)break;
  let x1,x2,y1,y2;
  if(mode==='dismiss') {
   const r=await d.ev(`(()=>{const e=document.querySelector('.main-inbox-mobile-swipe-handle');if(!e)return null;const r=e.getBoundingClientRect();return {...r.toJSON(),hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})()`);assert.ok(r?.width>0&&r.hit);x1=x2=r.x+r.width/2;y1=r.y+r.height/2;y2=Math.max(20,y1-230);
  } else {x1=x2=s.rect.x+s.rect.width/2;y1=y2=s.rect.y+s.rect.height/2;
   if(mode==='vertical-end'){y1=s.rect.bottom-65;y2=s.rect.y+55;}
   else {x1=mode==='next'?s.rect.right-65:s.rect.x+65;x2=mode==='next'?s.rect.x+65:s.rect.right-65;}
  }
  const args=[x1,y1,x2,y2].map(v=>String(Math.round(v*s.dpr)));
  out.gestures.push({atUtc:new Date().toISOString(),coordinates:args,durationMs:450});
  adb('shell','input','swipe',...args,'450');await sleep(600);
 }
 out.after=await d.ev(sample);out.state=await snapshot(d);
 assert.equal(out.state.actions,0);assert.equal(out.state.editorOpen,false);assert.equal(out.state.instrumentation.length,0);
 assert.equal(out.mutations.filter(x=>!['/rora/main/presence/heartbeat','/rora/realtime/v1/subscriptions','/rora/main/push/installations'].includes(x.path)).length,0,'Unexpected mutation');
 if(mode==='vertical-end')assert.ok(out.after.scrollHeight-out.after.clientHeight-out.after.scrollTop<=2&&out.after.lastFooterVisible);
 if(mode==='next'||mode==='previous')assert.notEqual(out.after.panel,out.before.panel);
 if(mode==='dismiss')assert.equal(out.after.open,false);
 out.result='PASS_CONTROLLER_ONLY';
}catch(e){out.result='FAIL_OR_INCOMPLETE';out.error=e.message;process.exitCode=1;}
finally{finish(d,out,filename);}
process.stdout.write(JSON.stringify({mode,result:out.result,error:out.error,before:out.before,after:out.after,file:filename})+'\n');

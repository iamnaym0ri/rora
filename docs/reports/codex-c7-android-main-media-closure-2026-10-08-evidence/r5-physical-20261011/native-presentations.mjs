import {connect,snapshot,finish,assert,tap,sleep,ui,topActivity,adb,R,C,frontendTree,PKG} from './common.mjs';
const out={atUtc:new Date().toISOString(),case:'R5_NATIVE_PRESENTATION_CANCEL',build:'pr-15',revision:5,R,C,frontendTree,fixture:323,cases:[]};let d;
const norm=rows=>[...rows].sort((a,b)=>a.keySha256.localeCompare(b.keySha256));
try{
 d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);assert.equal(out.before.attachmentCount,0);assert.equal(out.before.editorOpen,false);
 assert.ok(['ok','already open'].includes(await d.openThread(210)));
 for(const label of ['Choose files','Choose photos or videos','Take photo']){
  const item={label,atUtc:new Date().toISOString()};out.cases.push(item);
  await tap(d,`document.querySelector('button[aria-label="Attach image or file"]')`);await sleep(350);
  await tap(d,`[...document.querySelectorAll('.rora-device-option')].find(x=>x.textContent.startsWith(${JSON.stringify(label)}))`);
  await sleep(1000);item.activity=topActivity();assert.ok(item.activity&&!item.activity.startsWith(PKG));
  item.systemControls=ui.nodes().filter(n=>/^(Photos|Albums|Recent|Images|Videos|Select photos and videos|Browse|Cancel|Done|Add)$/i.test(n.text||n['content-desc']||'')).map(ui.brief);
  adb('shell','input','keyevent','4');await sleep(800);assert.ok((topActivity()||'').startsWith(PKG));
  item.after=await snapshot(d);assert.equal(item.after.attachmentCount,0);assert.equal(item.after.actions,0);assert.deepEqual(norm(item.after.drafts),norm(out.before.drafts));
  item.geometry=await d.ev(`({width:innerWidth,height:innerHeight,scale:visualViewport.scale,orientation:screen.orientation.type})`);assert.equal(item.geometry.orientation,'portrait-primary');item.result='PASS_EXTERNAL_PRESENTATION_CANCEL_PORTRAIT_RETURN';
 }
 out.after=await snapshot(d);out.result='PASS_CONTROLLER_NATIVE_CANCELLATION';
}catch(e){out.result='FAIL_OR_INCOMPLETE';out.error=String(e);process.exitCode=1;}finally{finish(d,out,'native-presentations.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,cases:out.cases.map(x=>({label:x.label,result:x.result,activity:x.activity,geometry:x.geometry}))},null,2)+'\n');

import {connect,finish,assert,adb,sleep,snapshot,R} from './common.mjs';
const out={atUtc:new Date().toISOString(),build:'pr-15',revision:5,R,case:'VIDEO323_FULLSCREEN_PRESENTATION_CANCEL'};let d;
try{d=await connect(out);out.before=await snapshot(d);assert.equal(out.before.actions,0);
 const doc=await d.s.send('DOM.getDocument',{depth:1});const q=await d.s.send('DOM.querySelector',{nodeId:doc.result.root.nodeId,selector:'[data-message-id="323"] video'});
 const tree=await d.s.send('DOM.describeNode',{nodeId:q.result.nodeId,depth:-1,pierce:true});const candidates=[];
 function walk(n){const a=n.attributes||[];if(a.includes('-webkit-media-controls-fullscreen-button')&&!a.includes('display: none;'))candidates.push(n.backendNodeId);for(const c of [...(n.children||[]),...(n.shadowRoots||[])])walk(c);}walk(tree.result.node);assert.equal(candidates.length,1);
 const resolved=await d.s.send('DOM.resolveNode',{backendNodeId:candidates[0]});
 const g=await d.s.send('Runtime.callFunctionOn',{objectId:resolved.result.object.objectId,functionDeclaration:'function(){const r=this.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,dpr:devicePixelRatio};}',returnByValue:true});out.nativeControl=g.result.result.value;assert.ok(out.nativeControl.width>0);
 const c=out.nativeControl;adb('shell','input','tap',String(Math.round((c.x+c.width/2)*c.dpr)),String(Math.round((c.y+c.height/2)*c.dpr)));await sleep(900);
 out.fullscreen=await d.ev(`({active:!!document.fullscreenElement,tag:document.fullscreenElement?.tagName,width:innerWidth,height:innerHeight,orientation:screen.orientation.type})`);assert.equal(out.fullscreen.active,true);
 adb('shell','input','keyevent','4');await sleep(700);out.returned=await d.ev(`({active:!!document.fullscreenElement,width:innerWidth,height:innerHeight,orientation:screen.orientation.type})`);assert.equal(out.returned.active,false);assert.equal(out.returned.orientation,'portrait-primary');
 out.after=await snapshot(d);assert.equal(out.after.actions,0);out.result='PASS_NATIVE_VIDEO_FULLSCREEN_AND_DISMISS';
}catch(e){out.error=String(e);out.result='FAIL_OR_INCOMPLETE';process.exitCode=1;}finally{finish(d,out,'fullscreen.json');}
process.stdout.write(JSON.stringify({result:out.result,error:out.error,fullscreen:out.fullscreen,returned:out.returned},null,2)+'\n');

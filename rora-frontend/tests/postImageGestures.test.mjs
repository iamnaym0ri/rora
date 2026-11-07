import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './contracts/cpSourceHarness.mjs';
import { clampFullZoom, zoomAbout, isFullViewExitSwipe, FULL_ZOOM } from '../src/blocks/features/showcase/useShowcaseFullZoom.js';
function fixture(withNext=true){
 const events=new Map(),windowEvents=new Map();let cleanup,closed=0,advanced=0,time=0;
 const image={offsetWidth:390,offsetHeight:293,getBoundingClientRect:()=>({left:0,top:203,width:390,height:293}),style:{}};
 const stage={clientWidth:390,clientHeight:700,dataset:{},querySelector:()=>image,getBoundingClientRect:()=>({left:0,top:0,width:390,height:700}),setPointerCapture:()=>{},addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:k=>events.delete(k)};
 const hook=sourceFunction('blocks/features/showcase/useShowcaseFullZoom.js','useShowcaseFullZoom',{useRef:value=>({current:value}),useEffect:fn=>{cleanup=fn();},window:{addEventListener:(k,fn)=>windowEvents.set(k,fn),removeEventListener:k=>windowEvents.delete(k)},clampFullZoom,zoomAbout,isFullViewExitSwipe,FULL_ZOOM,prefersReducedMotion:()=>true});
 hook({current:stage},()=>closed++,withNext?()=>advanced++:undefined);
 const emit=(type,x,y=350,id=1)=>events.get(type)?.({type,pointerId:id,clientX:x,clientY:y,pointerType:'touch',button:0,timeStamp:time+=40});
 return {emit,stage,image,cleanup:()=>cleanup(),counts:()=>({closed,advanced}),listeners:()=>events.size+windowEvents.size};
}
for(const [label,end,cancel,expected] of [
 ['right',[280,350],false,{closed:1,advanced:0}],['left',[20,350],false,{closed:0,advanced:1}],
 ['short',[160,350],false,{closed:0,advanced:0}],['vertical',[100,550],false,{closed:0,advanced:0}],
 ['cancelled',[20,350],true,{closed:0,advanced:0}],
])test(`actual image gesture ${label}`,()=>{const f=fixture();f.emit('pointerdown',120);f.emit('pointermove',...end);f.emit(cancel?'pointercancel':'pointerup',...end);assert.deepEqual(f.counts(),expected);});
test('single-image viewer retains left swipe no-op',()=>{const f=fixture(false);f.emit('pointerdown',120);f.emit('pointermove',20);f.emit('pointerup',20);assert.deepEqual(f.counts(),{closed:0,advanced:0});});
test('double-tap zoom then right pan cannot close or advance',()=>{const f=fixture();for(let i=0;i<2;i++){f.emit('pointerdown',150);f.emit('pointerup',150);}assert.equal(f.stage.dataset.zoomed,'true');f.emit('pointerdown',120);f.emit('pointermove',280);f.emit('pointerup',280);assert.deepEqual(f.counts(),{closed:0,advanced:0});});
test('two-finger pinch cannot dismiss or advance',()=>{const f=fixture();f.emit('pointerdown',100,350,1);f.emit('pointerdown',250,350,2);f.emit('pointermove',320,350,2);f.emit('pointerup',100,350,1);f.emit('pointerup',320,350,2);assert.deepEqual(f.counts(),{closed:0,advanced:0});assert.equal(f.stage.dataset.zoomed,'true');});
test('unmount removes pointer and window listeners',()=>{const f=fixture();assert.equal(f.listeners(),5);f.cleanup();assert.equal(f.listeners(),0);});

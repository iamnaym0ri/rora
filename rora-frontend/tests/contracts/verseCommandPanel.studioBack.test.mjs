import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
const path='rora-frontend/src/designStudio/DesignStudioOverlay.jsx';
const source=process.env.CP_TEST_SOURCE_REF?execFileSync('git',['show',`${process.env.CP_TEST_SOURCE_REF}:${path}`],{encoding:'utf8'}):readFileSync(new URL('../../src/designStudio/DesignStudioOverlay.jsx',import.meta.url),'utf8');
const code=source.slice(source.indexOf('  const requestClose ='),source.indexOf('  // ── Focus and keyboard ownership'));
function harness(state={}){
 const log=[],ref={current:null},ctx={dirty:false,dialogOpen:false,sheetOpen:false,applyState:{},...state,closeRequestRef:ref,useCallback:f=>f,useEffect:f=>f(),emit:(...a)=>log.push(a),STUDIO_EVENTS:{},onClose:()=>log.push('closed'),setDialogOpen:v=>log.push(['dialog',v]),setSheetOpen:v=>log.push(['sheet',v]),setApplyState:f=>log.push(['apply',f(state.applyState)]),setDraft:()=>{},applyCanonicalBase:()=>{},contract:{}};
 vm.runInNewContext(code,ctx);return {log,back:()=>{assert.equal(typeof ref.current,'function');ref.current();}};
}
test('clean native dismissal closes through the settled close callback',()=>{const h=harness();h.back();assert.ok(h.log.includes('closed'));});
test('dirty native dismissal opens guard without closing',()=>{const h=harness({dirty:true});h.back();assert.deepEqual(h.log.at(-1),['dialog',true]);assert.ok(!h.log.includes('closed'));});
test('Back on discard dialog keeps the draft',()=>{const h=harness({dirty:true,dialogOpen:true});h.back();assert.deepEqual(h.log.at(-1),['dialog',false]);assert.ok(!h.log.includes('closed'));});
test('native Back dismisses map before attempting Studio close',()=>{const h=harness({dirty:true,sheetOpen:true});h.back();assert.deepEqual(h.log.at(-1),['sheet',false]);assert.ok(!h.log.includes('closed'));});

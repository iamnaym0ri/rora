import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
const path='rora-frontend/src/blocks/features/reader/useReaderRuntime.js';
const source=(process.env.CP_TEST_SOURCE_REF?execFileSync('git',['show',`${process.env.CP_TEST_SOURCE_REF}:${path}`],{encoding:'utf8'}):readFileSync(new URL('../../src/blocks/features/reader/useReaderRuntime.js',import.meta.url),'utf8')).replaceAll('\r\n','\n');
function harness({dirty=false,saving=false}={}){
 const log=[];let back;
 const transition=source.slice(source.indexOf('  const requestTransition ='),source.indexOf('  const confirmDiscard ='));
 const close=source.slice(source.indexOf('  const closeCompose ='),source.indexOf('  useEffect(() => {\n    const onKey',source.indexOf('  const closeCompose =')));
 const ctx={dirty,compose:{},pending:{save:saving},verseId:71,draftCache:{delete:()=>log.push('cache-deleted')},setCompose:v=>log.push(['compose',v]),setDraft:v=>log.push(['draft',v]),setDraftBaseline:()=>{},setDraftError:()=>{},setDiscard:v=>log.push(['guard',v.reason]),useCallback:f=>f,useDismissLayer:(open,fn)=>{if(open)back=fn;}};
 vm.runInNewContext(transition+close,ctx);return {log,back:()=>{assert.equal(typeof back,'function');back();}};
}
test('Reader composer native Back closes a clean draft through the existing transition',()=>{const h=harness();h.back();assert.ok(h.log.includes('cache-deleted'));assert.deepEqual(h.log[0],['compose',null]);});
test('Reader composer native Back keeps a dirty draft behind the existing guard',()=>{const h=harness({dirty:true});h.back();assert.deepEqual(h.log,[['guard','Leave the editor?']]);});
test('Reader composer native Back is absorbed while publication is pending',()=>{const h=harness({dirty:true,saving:true});h.back();assert.deepEqual(h.log,[]);});

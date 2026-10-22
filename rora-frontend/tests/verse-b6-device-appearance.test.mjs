import test from 'node:test';
import assert from 'node:assert/strict';
import {verseDeviceAppearance} from '../src/platform/verseDeviceAppearance.js';
test('Main and desktop callers retain the unmarked existing device sheet',()=>{
 assert.equal(verseDeviceAppearance({closest:()=>null},()=>{throw Error('Main style must not be read');}),undefined);
});
test('a phone Verse inherits its nearest painted surface without crossing its runtime boundary',()=>{
 const runtime={parentElement:{backgroundColor:'red'}},surface={parentElement:runtime,backgroundColor:'rgb(234, 238, 242)',color:'rgb(14, 14, 15)',fontFamily:'Archivo'},clear={parentElement:surface,backgroundColor:'rgba(0, 0, 0, 0)'};
 const input={closest:()=>runtime,parentElement:clear};
 assert.deepEqual(verseDeviceAppearance(input,n=>n),{'--vd-bg':surface.backgroundColor,'--vd-fg':surface.color,'--vd-font':'Archivo'});
 surface.backgroundColor='transparent';runtime.backgroundColor='transparent';
 assert.equal(verseDeviceAppearance(input,n=>n),undefined);
});

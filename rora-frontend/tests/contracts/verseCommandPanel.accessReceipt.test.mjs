import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import React from 'react';
import {transformSync} from 'esbuild';
const path='rora-frontend/src/blocks/features/actionSheetBlock.jsx';
const source=process.env.CP_TEST_SOURCE_REF?execFileSync('git',['show',`${process.env.CP_TEST_SOURCE_REF}:${path}`],{encoding:'utf8'}):readFileSync(new URL('../../src/blocks/features/actionSheetBlock.jsx',import.meta.url),'utf8');
const component=source.slice(source.indexOf('function RequestAccessSheet('),source.indexOf('// PHASE 11UX Phase 4',source.indexOf('function RequestAccessSheet(')));
function harness(error,channelId=2010){
 const states=[],calls=[];let cursor=0;
 const ctx={React,useState:initial=>{const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],v=>{states[i]=v}];},axios:{post:async(url,body)=>{calls.push({url,body});if(error)throw error;return {data:{request:{status:'pending'}}};}}};
 vm.runInNewContext(transformSync(component,{loader:'jsx',format:'cjs',jsxFactory:'React.createElement'}).code,ctx);
 const render=()=>{cursor=0;return ctx.RequestAccessSheet({payload:{channelId},ctx:{verseId:71},close(){}})};
 const nodes=e=>!e||typeof e!=='object'?[]:[e,...React.Children.toArray(e.props?.children).flatMap(nodes)];
 const text=e=>typeof e==='string'?e:typeof e==='number'?String(e):React.Children.toArray(e?.props?.children).map(text).join(' ');
 return {render,nodes,text,calls};
}
for(const code of [null,'REQUEST_PENDING'])test(`pending access receipt describes approval without claiming notification or a grant (${code||'created'})`,async()=>{
 const h=harness(code?{response:{status:409,data:{code}}}:null),tree=h.render();
 h.nodes(tree).find(e=>e.type==='textarea').props.onChange({target:{value:'x'.repeat(260)}});
 await h.nodes(h.render()).find(e=>e.props?.['data-role']==='sheet-submit').props.onClick();
 assert.equal(h.calls.length,1);assert.equal(h.calls[0].url,'/verses/71/channels/2010/accessRequests');assert.equal(h.calls[0].body.note.length,240);
 const receipt=h.text(h.nodes(h.render()).find(e=>e.props?.['data-role']==='request-sent-copy'));
 assert.match(receipt,/approve or decline/i);assert.match(receipt,/after access is approved/i);
 assert.doesNotMatch(receipt,/notified|invite you|change the channel|access has been granted/i);
});
test('permission refusal stays in the form and cannot produce a sent receipt',async()=>{
 const h=harness({response:{status:403,data:{error:'Access request refused'}}});
 await h.nodes(h.render()).find(e=>e.props?.['data-role']==='sheet-submit').props.onClick();
 assert.equal(h.calls.length,1);assert.equal(h.nodes(h.render()).some(e=>e.props?.['data-role']==='request-sent-copy'),false);
 assert.match(h.text(h.render()),/Access request refused/);
});
test('no channel produces a truthful destination refusal and no request',()=>{
 const h=harness(null,null);assert.match(h.text(h.render()),/need a channel/);assert.equal(h.calls.length,0);assert.equal(h.nodes(h.render()).some(e=>e.props?.['data-role']==='sheet-submit'),false);
});

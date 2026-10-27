import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {step,tap,button,prefix,cap,back} from './flow.mjs';
const results=[];
const state=()=>step('read',`({text:document.getElementById('root').innerText,error:document.querySelector('.v-command-panel-design-notice[data-tone="error"]')?.innerText,slots:[...document.querySelectorAll('.cp-task-row')].map(e=>({text:e.innerText,disabled:e.disabled})),editor:!!document.querySelector('.v-command-panel-design-workspace'),requests:window.__CP05_FIXTURE__?.requests})`).value;
const capture=name=>{cap(name);const value=state();results.push({name,...value});writeFileSync(new URL('native-results.json',import.meta.url),JSON.stringify(results,null,2)+'\n');return value;};
const onlyReads=s=>assert.equal(s.requests.filter(r=>r.method!=='get').length,0);
const group=process.argv[2]||'failures';
if(group==='failures')for(const [label,name,retries] of [['Images failed','503',2],['Images missing','404',1],['Images network','network',1],['Images unknown','unknown',1]]){
 step('goto',label); let s=capture(name+'-unavailable');
 assert.match(s.error,/could not be loaded/);assert.doesNotMatch(s.text,/Not set/);assert.equal(s.slots.length,3);assert.ok(s.slots.every(e=>e.disabled));assert.equal(s.editor,false);
 prefix('Hero image');s=capture(name+'-editor-held');assert.match(s.error,/could not be loaded/);assert.equal(s.editor,false);onlyReads(s);assert.equal(s.requests.length,1);
 for(let i=1;i<=retries;i++){button('Retry');s=capture(name+'-retry-'+i);if(i<retries){assert.match(s.error,/could not be loaded/);assert.ok(s.slots.every(e=>e.disabled));}else {assert.equal(s.error,undefined);assert.ok(s.slots.every(e=>!e.disabled));assert.ok(s.slots.every(e=>e.text.includes('Set')));}assert.equal(s.requests.length,1+i);onlyReads(s);}
 prefix('Hero image');s=capture(name+'-editor-ready');assert.equal(s.editor,true);assert.match(s.text,/Replace image/);onlyReads(s);back();s=capture(name+'-back');assert.equal(s.editor,false);assert.equal(s.slots.length,3);
}
if(group==='states')for(const [label,name,slot,expect] of [['Appearance held','checking','Verse search image',/being checked.*current image stays.*Come back/s],['Images awaiting review','review','Hero image',/awaiting review.*current image stays.*Come back/s],['Appearance refused','refused','Verse search image',/not approved.*current image stays.*Choose another/s]]){
 step('goto',label);capture(name+'-index');prefix(slot);const s=capture(name+'-editor');assert.match(s.text,expect);assert.equal(s.editor,true);onlyReads(s);back();capture(name+'-back');
}
if(group==='states'){step('goto','Images empty');const s=capture('empty-index');assert.equal(s.error,undefined);assert.ok(s.slots.every(e=>!e.disabled&&e.text.includes('Not set')));prefix('Hero image');const edit=capture('empty-editor');assert.match(edit.text,/Choose image/);onlyReads(edit);back();}
if(group==='lifecycle'){
 step('goto','Leave');button('Leave this Verse');cap('leave-confirm');
 let s=state();assert.match(s.text,/Leave Fixture community/);assert.doesNotMatch(s.text,/Yes, do it/);onlyReads(s);results.push({name:'leave-confirm',...s});
 button('Cancel');s=capture('leave-cancel');onlyReads(s);assert.equal(step('read',"document.querySelectorAll('[role=alertdialog]').length").value,0);
 step('goto','Lifecycle');prefix('Danger zone');prefix('Archive Fixture community');cap('archive-confirm');s=state();assert.match(s.text,/Archive Fixture community/);assert.doesNotMatch(s.text,/Yes, do it/);onlyReads(s);results.push({name:'archive-confirm',...s});button('Cancel');s=capture('archive-cancel');onlyReads(s);
}
writeFileSync(new URL('native-'+group+'.json',import.meta.url),JSON.stringify(results,null,2)+'\n');
process.stdout.write(JSON.stringify({group,captures:results.length,passed:true})+'\n');

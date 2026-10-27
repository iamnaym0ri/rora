// Review-only: source fb33769f + client86a9781b, no file mutation or network.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const FRONTEND=p=>resolve(root,'rora-frontend/src',p);
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?walk(join(dir,d.name)):[join(dir,d.name)]);
const files=walk(FRONTEND('')).filter(f=>!f.endsWith('/commandResult.js') && /partiallyApplied\(/.test(readFileSync(f,'utf8')));
const contract=readFileSync(join(root,'backend-logic/tests/commandPanelPhase8.contract.mjs'),'utf8');
const marker='await test("[rendering] the body receipt is persistent, accessible, and explicitly clearable", async () => {';
const start=contract.indexOf(marker)+marker.length;
assert(start>=marker.length);
let body=contract.slice(start,contract.indexOf('\n});',start));
body=body.replace('const { execFileSync } = await import("node:child_process");','');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
const checkReceipt=new AsyncFunction('assert','readFileSync','FRONTEND','resolve','REPO_ROOT','execFileSync',body);
const run=transform=>checkReceipt(assert,(f,enc)=>transform(f,readFileSync(f,enc)),FRONTEND,resolve,root,()=>files.join('\n'));
await run((f,text)=>text);
process.stdout.write('PASS exact revised receipt assertion on source86a9781b\n');
await assert.rejects(()=>run((f,text)=>f.endsWith('/commandOutcome.js')?text.replace('reason: outcome.reason, message:', 'reason: outcome.reason, explanation:'):text),/partial result without a message/);
process.stdout.write('PASS removing one partial message in memory is rejected\n');
for(const key of ['applied','notApplied']){
 await assert.rejects(()=>run((f,text)=>f.endsWith('/commandOutcome.js')?text.replaceAll('outcome.'+key,'outcome.omittedList'):text));
 process.stdout.write('PASS omitting '+key+' source use in memory is rejected\n');
}
const {commandOutcome,intentOutcome}=await import(pathToFileURL(FRONTEND('commands/commandOutcome.js')));
const {normalizeCommandResult,COMMAND_RESULT_STATE}=await import(pathToFileURL(FRONTEND('commands/commandResult.js')));
for(const [name,status,data,want] of [
 ['role removal unavailable',503,{code:'ROLE_REMOVAL_UNAVAILABLE',reason:'holder_clear_requires_upgrade',error:'Nothing was changed.'},'unavailable'],
 ['multi attachment unavailable',503,{code:'CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE'},'unavailable'],
 ['uncoded503',503,{},'uncertain'],['uncoded500',500,{},'uncertain'],
 ['pending upload',202,{},'pending_review'],['removed role',409,{reason:'role_removed'},'refused_invalid'],
]){
 const result=commandOutcome({response:{status,data}});
 assert.equal(result.outcomeState,want);
 const normalized=normalizeCommandResult(intentOutcome(result),{commandId:'fixture:operation',intent:'FIXTURE'});
 assert.equal(normalized.commandId,'fixture:operation');assert.equal(normalized.intent,'FIXTURE');
 assert.equal(normalized.state,result.state);assert.equal(normalized.message,result.message);
 process.stdout.write('PASS '+name+' preserves classification and normalized identity\n');
}
const partial=commandOutcome({response:{status:200,data:{outcome:{state:'partially_applied',applied:['resource_created'],notApplied:['requested_placement_attached']}}}});
assert.match(partial.message,/Saved in the library/);assert.match(partial.message,/Placement not attached/);
assert.equal(partial.state,COMMAND_RESULT_STATE.PARTIALLY_APPLIED);
process.stdout.write('PASS partial explanation includes both saved and unfinished parts\n');
assert.notEqual(normalizeCommandResult(intentOutcome(undefined),{}).state,'completed');
process.stdout.write('PASS untyped result is never a confirmed success\n');
process.stdout.write('Receipt/outcome review: 12/12 checks passed\n');

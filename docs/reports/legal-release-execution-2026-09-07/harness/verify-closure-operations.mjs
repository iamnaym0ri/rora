// Real private filesystem/CLI rehearsal; synthetic references, no email or DB.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {intakeCase, qualifyRemoval, appendCaseSnapshot, responseDraft} from '../../../../backend-logic/shared/legalCaseWorkflow.js';
const root=fileURLToPath(new URL('../../../../',import.meta.url));
const directory=await fs.mkdtemp('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/closure-20260908/operations-');
await fs.chmod(directory,0o700);
const now=new Date(), receivedAt=new Date(+now-40*3600000).toISOString();
let item=intakeCase({category:'intimate_image',receivedAt,messageRef:'synthetic:message',contactRef:'synthetic:recipient'},now);
item=qualifyRemoval(item,{validReceivedAt:receivedAt,decisionRef:'synthetic:valid-notice'},now);
await appendCaseSnapshot(directory,item);
await fs.writeFile(path.join(directory,'response-draft.json'),JSON.stringify(responseDraft(item,'receipt'))+'\n',{mode:0o600});
const run=()=>spawnSync(process.execPath,[path.join(root,'backend-logic/scripts/watchLegalCases.mjs')],{env:{...process.env,RORA_LEGAL_CASE_DIRECTORY:directory},encoding:'utf8'});
const first=run();assert.equal(first.status,0);assert.match(first.stdout+first.stderr,/Operator action required/);
const state=JSON.parse(await fs.readFile(path.join(directory,'alert-state.json'),'utf8'));
assert.equal(Object.keys(state).length,1);
const restart=run();assert.equal(restart.status,0);assert.doesNotMatch(restart.stdout+restart.stderr,/Operator action required/);
await fs.mkdir(path.join(directory,'.case-index-lock'),{mode:0o700});
const locked=run();assert.equal(locked.status,1);assert.match(locked.stdout+locked.stderr,/EEXIST/);
await fs.rmdir(path.join(directory,'.case-index-lock')); // This harness owns the synthetic lock.
const recovered=run();assert.equal(recovered.status,0);
for(const r of [first,restart,locked,recovered]) {
 assert.ok(!(r.stdout+r.stderr).includes(directory));assert.ok(!(r.stdout+r.stderr).includes(item.reference));
}
const service=spawnSync('systemctl',['--user','restart','rora-legal-case-watch.service','rora-privacy-delivery-expiry.service'],{encoding:'utf8'});
assert.equal(service.status,0);
const show=spawnSync('systemctl',['--user','show','rora-legal-case-watch.service','rora-privacy-delivery-expiry.service','--property=Id,Result,ExecMainStatus,ExecMainStartTimestamp,ExecMainExitTimestamp'],{encoding:'utf8'});
assert.equal(show.status,0);assert.ok(!show.stdout.includes('Result=failed'));
const timers=spawnSync('systemctl',['--user','is-active','rora-legal-case-watch.timer','rora-privacy-delivery-expiry.timer'],{encoding:'utf8'});
assert.equal(timers.status,0);
const result={observedAt:new Date().toISOString(),environment:'private synthetic CLI and real installed user services',intakeBeforeFutureTerms:true,validNoticeDeadlineHours:48,approachingAlertEmitted:true,restartDeduplicated:true,lockFailureExit:locked.status,lockRecoveryPassed:true,privateDetailsLogged:false,responseDraft:'private_synthetic_not_sent',installedServices:show.stdout.trim(),timers:timers.stdout.trim().split('\n'),externalEmailSent:0,mailboxReplyObserved:false,productionRemovalProven:false,alertSink:'local systemd journal only; no owner push receipt',availability:'workstation user manager; absence coverage not established'};
await fs.writeFile(path.join(root,'docs/reports/legal-release-execution-2026-09-07/closure-operations-proof.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result,null,2)+'\n');

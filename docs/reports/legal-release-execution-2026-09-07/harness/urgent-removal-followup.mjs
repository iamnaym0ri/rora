import fs from 'node:fs';import {execFileSync} from 'node:child_process';
import {intakeCase,qualifyRemoval,responseDraft,dueCases} from '../../../../backend-logic/shared/legalCaseWorkflow.js';
const proof=JSON.parse(fs.readFileSync(new URL('../storage-gateway-followup.json',import.meta.url)));
const directory='/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/final-followup/synthetic-case-drill';fs.mkdirSync(directory,{mode:0o700,recursive:true});
const now=new Date();let item=intakeCase({category:'intimate_image',receivedAt:proof.observedAt,messageRef:'synthetic:owner-authorized-harmless-fixture',contactRef:'private:authorized-test-destination'},now);
// This is a controlled test scenario, not intake of a real victim's notice.
fs.writeFileSync(directory+'/cases.jsonl',JSON.stringify({...item,synthetic:true})+'\n',{mode:0o600});
const watch=new URL('../../../../backend-logic/scripts/watchLegalCases.mjs',import.meta.url).pathname;
let alert;
try{const log=execFileSync('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/node22-bin/node',[watch],{env:{...process.env,RORA_LEGAL_CASE_DIRECTORY:directory},encoding:'utf8',stdio:['ignore','pipe','pipe']});fs.writeFileSync(new URL('../synthetic-case-alert.log',import.meta.url),log);alert='actual_local_logger_output';}catch{alert='failed';}
item=qualifyRemoval(item,{validReceivedAt:item.receivedAt,decisionRef:'synthetic:covered-valid-notice-scenario'},now);
const after=proof.checks.filter(c=>c.label.includes('after_delete'));
const report={observedAt:now.toISOString(),scope:'simulated valid NCII notice; actual harmless 1x1 image and known identical copy; no real reporter or user enforcement',
 receivedAt:item.receivedAt,deadline:item.deadline,clockHours:(Date.parse(item.deadline)-Date.parse(item.receivedAt))/3600000,
 nonuserRoute:'public contact; no account used in drill',alert,actualMailResult:'mail-drill-followup.json',knownCopyBytesVerified:proof.checks.some(c=>c.label==='private_authorized_download'&&c.fixtureBytes),
 actualRemovalChecks:after,caseClosed:false,disposition:'origin copies removed, edge still serves cached copy; retain open remediation item',
 completionFeedback:{...responseDraft(item,'outcome'),contactRef:'private',body:'Synthetic drill: origin removal succeeded, but the cached copy remains reachable. The case cannot be marked complete. No real complaint or personal data is involved.',state:'prepared_not_sent'},
 ordinarySupportDeadline:dueCases([{reference:'synthetic:support',category:'support',status:'review',deadline:null}],now)[0].deadline,
 staffingCoverageVerified:false};
fs.writeFileSync(directory+'/cases.jsonl',JSON.stringify({...item,synthetic:true,status:'remediation_pending'})+'\n',{mode:0o600});
fs.writeFileSync(new URL('../urgent-removal-followup.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
process.stdout.write(JSON.stringify({clockHours:report.clockHours,alert,caseClosed:false})+'\n');

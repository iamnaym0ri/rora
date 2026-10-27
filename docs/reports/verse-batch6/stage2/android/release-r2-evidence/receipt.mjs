// Reconcile saved release evidence; performs no phone or network operation.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('.',import.meta.url), raw=p=>readFileSync(new URL(p,root),'utf8').replace(/^\uFEFF/,''), read=p=>JSON.parse(raw(p));
const privateRoot='C:/Users/Joshua/.local/state/rora-device/evidence/verse-b6s2-release-r2/';
const capture=n=>JSON.parse(readFileSync(privateRoot+n+'.json','utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const artifact=read('artifact.json'),pre=read('preservation-preinstall.json'),post=read('preservation-postinstall.json'),final=read('preservation-final.json'),status=read('status-final.json');
for(const snapshot of [post,final]){
 for(const key of ['accountIds','journalHash','rows','localStorage','route'])assert.deepEqual(snapshot[key],pre[key],key);
 for(const name of ['connect.sid','rora_push_install'])assert.deepEqual(snapshot.cookies.filter(c=>c.name===name),pre.cookies.filter(c=>c.name===name),name);
}
assert.deepEqual(pre.accountIds,['30']);assert.equal(pre.rows.length,0);
assert.ok(raw('installed-r2.txt').includes(artifact.sha256));assert.match(raw('install.txt'),/Success/);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);assert.equal(raw('font-final.txt').trim(),'1.0');
for(const name of ['reader','showcase','hub']){
 assert.match(capture(name+'-open').route,/^\/verse\//);
 assert.match(capture(name+'-panel').text,/Command Panel/);assert.match(capture(name+'-panel').text,/Exit Verse$/);
 assert.match(capture(name+'-exit').route,/^\/main\//);
 assert.equal(capture(name+'-overview').overflow,false);assert.equal(capture(name+'-resources').overflow,false);
}
assert.equal(capture('reader-exit').route,'/main/broadr/preview');
for(const name of ['showcase','hub']){assert.equal(capture(name+'-exit').route,'/main/verses');assert.match(capture(name+'-overview').text,/ROLE\nMember/);assert.doesNotMatch(capture(name+'-panel').text,/Insights|Content and identity|Health|Setup/);}
assert.equal(capture('main-feed-loaded').route,'/main/feed');assert.doesNotMatch(capture('main-feed-loaded').text,/LOADING/);assert.match(capture('main-feed-loaded').text,/SHOWCASE WORK/);
for(const name of ['reader-overview','reader-insights'])assert.doesNotMatch(capture(name).text,/\bPOSTS\b|\bROOMS\b|CHANNEL REQUESTS/);
assert.match(capture('reader-health-details').text,/Rora is checking this Verse\./);assert.match(capture('reader-health-details').text,/275 expected check-ins were missed/);
assert.match(capture('reader-members').text,/1 member/);assert.match(capture('reader-roles').text,/No custom roles yet/);assert.match(capture('reader-moderation').text,/No reports with this status/);assert.match(capture('reader-setup').text,/3 of 6 complete · 3 remaining/);
for(const name of ['reader','showcase','hub'])assert.match(capture(name+'-resources').text,/Nothing here yet/);
assert.doesNotMatch(capture('reader-resources').text,/Your uploads/);
const smoke=[
 {item:1,result:'PASS',scope:'Account 30, Main Feed and Verses loaded'},
 {item:2,result:'PASS',scope:'Reader owner, Showcase member, Hub member opened; nested hardware Back and explicit Exit return to Main origins'},
 {item:3,result:'FAIL',classification:'coverage prerequisite',scope:'All three lit panels and Overview pass; Reader Insights recipe-specific. Hub/Showcase member has no Insights; Hub owner request metric not exposed'},
 {item:4,result:'PASS',scope:'Reader Health monitoring current (contract text Rora is checking this Verse); historical coverage gaps keep verdict unknown'},
 {item:5,result:'FAIL',classification:'empty-data/checklist mismatch',scope:'All resource lists load truthful empty states. No populated item or pending upload exists in selected scopes; owner upload zero-state intentionally omitted'},
 {item:6,result:'PASS',scope:'Reader owner Members, Roles and Reports load (1 member/0 custom roles/0 open reports); no owner claim for other recipes'},
 {item:7,result:'FAIL',classification:'coverage prerequisite',scope:'Hub member has no Content and identity; no privilege expansion or account switch'},
 {item:8,result:'FAIL',classification:'coverage prerequisite',scope:'Showcase member has no Wall identity, Works/series/featured or statement editor; live current-value/disabled-Save check unverified'},
 {item:9,result:'PASS',scope:'Reader owner Setup 3/6 complete, 3 remaining, six matching step states'},
 {item:10,result:'PASS',scope:'Exit Verse last and native-working on all three panels'}
];
const pngs=readdirSync(privateRoot).filter(n=>n.endsWith('.png'));
const receipt={source:artifact.source,ref:artifact.ref,artifact,installedAt:status.rora.lastUpdateTime,installedSha256:artifact.sha256,
 preservation:{account:30,draftsBefore:0,draftsAfter:0,pendingActionsBefore:0,pendingActionsAfter:0,journalHash:pre.journalHash,journalExact:true,sessionExact:true,pushExact:true,localStorageExact:true,returnRoute:final.route,xsrfHashChanged:true,fontBefore:1,fontAfter:1,settingsChanged:false,lock:null,forwards:null,keyboardShown:false},
 smoke,summary:{pass:6,failIncomplete:4,newConfirmedProductDefects:0},
 limits:['Owner-only Hub and Showcase checks unavailable to signed-in account 30; no real-account write or role/account change used to obtain coverage.','Resources selected scopes empty; pending-upload zero-state not rendered by source. Checklist mismatch, not a fabricated upload.','All18 P-half reasons remain UNVERIFIED; no write/second-device/full-tier/owner-acceptance promotion.','No batch-verified. Standby for owner review.'],
 privateEvidence:{directory:privateRoot,screenshots:pngs.map(name=>({name,sha256:hash(readFileSync(privateRoot+name))})),actionsSha256:hash(readFileSync(privateRoot+'actions.jsonl'))},
 harnessLimits:['Technical details is summary, not button: initial selector refusal retained; corrected native summary tap captured.','Covered underlying Open Verse menu refused by bounded reveal while panel remained open; no target tap. Actual panel Health then used.','Initial Main loading snapshot retained; settled Feed capture separately proved content.']};
writeFileSync(new URL('android-install-receipt.json',root),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({source:receipt.source,apk:artifact.sha256,preservation:receipt.preservation,summary:receipt.summary,screenshots:pngs.length})+'\n');

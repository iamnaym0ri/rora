import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root=new URL('.',import.meta.url), raw=n=>readFileSync(new URL(n,root),'utf8').replace(/^\uFEFF/,''), read=n=>JSON.parse(raw(n)), val=n=>read(n+'.json').value;
const sha=b=>createHash('sha256').update(b).digest('hex');
const product='ed47ded9c15fed730fa28bd230f4c2d4ed40d2a3', base='02a61e7bdfe86b416e817beea5ac01bd928b51a7', server='7c4e6cc45c8d5ab65874c657125518112866cdb1';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
assert.equal(git('rev-parse',`${product}:rora-frontend/src`),git('rev-parse','HEAD:rora-frontend/src'));
assert.equal(git('rev-parse',`${product}:backend-logic`),git('rev-parse',`${server}:backend-logic`));
assert.equal(git('rev-parse',`${product}:shared/contracts`),git('rev-parse',`${server}:shared/contracts`));
const pre=read('pre-fixture.json'),post=read('preservation-after.json'),status=read('final-status.json');
assert.deepEqual(post.accountIds,['30']);
for(const k of ['accountIds','route','journalHash','rows','localStorage'])assert.deepEqual(pre[k],post[k],k);
for(const name of ['connect.sid','rora_push_install'])assert.equal(pre.cookies.find(c=>c.name===name)?.hash,post.cookies.find(c=>c.name===name)?.hash,name);
assert.equal(raw('font-original-scale.txt').trim(),'1.0');assert.equal(raw('font-larger-scale.txt').trim(),'1.08');assert.equal(raw('font-restored-scale.txt').trim(),'1.0');assert.equal(raw('font-final-scale.txt').trim(),'1.0');
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
const specs=[['cp09-fixes-fixture',true,'3d8a1f88ec637eb9d178ca5c0eb97ea93e09874c'],['cp09-fixes-fixture3',true,product],['cp09-fixes-final3',false,product]];
const artifacts=specs.map(([tag,fixture,source])=>{
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of ['__CP09_FULL__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','Fixture tasks'])assert.equal(js.includes(marker),fixture);
 return {path,sha256:sha(bytes),bytes:bytes.length,source,fixture,hostname:config.server.hostname};
});
assert.ok(raw('installed-apk.txt').includes(artifacts.at(-1).sha256));
assert.ok(raw('signature-final.txt').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const report=val('report-final-send-targets'),details=report.controls.find(c=>c.role==='report-details'),send=report.controls.find(c=>c.role==='report-submit'),close=report.controls.find(c=>c.role==='sheet-close');
assert.ok(close.top>=36);assert.ok(details.top>=close.bottom);assert.ok(send.bottom<=474);assert.equal(report.outer,0);assert.equal(report.below44.length,0);
const result=val('report-final-result');assert.match(result.text,/Your report has been sent to the verse moderators/);
assert.equal(result.requests.filter(r=>r.method==='post'&&r.path.endsWith('/moderation/reports')).length,1);
assert.match(val('setup-final-back').text,/2 of 6 complete/);assert.match(val('setup-final-back').active,/data-setup-key="add-first-reference"/);
assert.doesNotMatch(val('setup-final-index-clear').text,/2 of 6 complete/);
const resource=val('resource-larger-reopen');assert.match(resource.text,/Source Link CP09 raised/);
assert.equal(resource.requests.filter(r=>r.method==='patch'&&r.path.endsWith('/resources/res-link')).length,1);
assert.ok(resource.requests.filter(r=>r.method==='get'&&r.path.endsWith('/resources/res-link')).length>=2);
const channel=val('channel-field-refusal'),requests=channel.requests.filter(r=>r.method==='post'&&r.path.endsWith('/rooms/1000/channels'));
assert.equal(requests.length,1);assert.equal(requests[0].body.kind,'text');assert.equal(requests[0].body.write_policy,'members');assert.equal(requests[0].body.read_policy,'members');assert.equal(requests[0].body.posting_mode,'free');
assert.match(channel.text,/NOT SAVED\. INVALID KIND/);
const smoke=read('ordinary-smoke.json');assert.equal(smoke[0].value.fixture,false);assert.equal(smoke.at(-1).value.path,pre.route);assert.equal(smoke.at(-1).value.dialogs,0);
const targets=readdirSync(root).filter(n=>n.endsWith('-targets.json')&&!n.startsWith('report-larger')).map(name=>{
 const v=read(name).value;return {name,root:v.root,count:v.controls.length,below44:v.below44,below48:v.below48.length};
});
const receipt={product,base,server,sharedClientTree:git('rev-parse',`${product}:rora-frontend/src`),artifacts,
 installed:{...artifacts.at(-1),lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalHash:post.journalHash,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(d=>d.host===c.host&&d.name===c.name&&d.hash===c.hash)).map(c=>({name:c.name,after:post.cookies.some(d=>d.name===c.name)?'changed':'absent from final disk snapshot'}))},
 font:{original:1,observed:1.08,restored:1,effectiveNormalRangeSteps:1},
 proof:{report:{closeTop:close.top,safeTop:36,detailsBottom:details.bottom,sendBottom:send.bottom,keyboardTop:474,outer:report.outer,requests:1},setup:'Visible and native Back to Setup; final index navigation does not retain Setup origin',resources:'One PATCH; fresh GET/reopen; Save bottom443.86 above IME474 at OS1.08; unchanged resource code from 3d8a1f88',channel:'One allowed-value create request; synthetic 400 reason retained; no resend',ordinary:'Profile menu + hardware Back, no real business actions'},
 targets,final:{lock:null,forwards:null,keyboardShown:false,fontScale:1},
 limits:['No production mutation or installed backend write proof; all writes use isolated memory fixtures.','All-target >=48dp criterion fails; accepted circles are44px. Shell input42.58px and Hub room select38px are new P2 findings, for coordinator disposition.','Members detail, Roles and report decisions use component fixtures; no full-host a11y certification.','TalkBack and all remaining CP09 inventory remain unverified.','iPhone successor/final ios-source and final candidate pending; no owner acceptance or release claim.'],
 screenshots:readdirSync(root).filter(n=>n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,root)))}))};
writeFileSync(new URL('android-install-receipt.json',root),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({installed:receipt.installed,preservation:receipt.preservation,font:receipt.font,proof:receipt.proof,final:receipt.final})+'\n');

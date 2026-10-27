import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root=new URL('.',import.meta.url),raw=n=>readFileSync(new URL(n,root),'utf8').replace(/^\uFEFF/,''),read=n=>JSON.parse(raw(n)),val=n=>read(n+'.json').value;
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const base='b3c942e4beff23a3328862c03a064474f03d44a3',fixtureSource='d9383cfe29d41e6b7f28123cb97b3dcc3058ab88',product='741bef2a72ad8a29aad5e3dfd4817e2173afebf7',server='5f938b1e404fe4aa74aef1602b747cb0bb70eb19';
for(const path of ['rora-frontend/src','rora-frontend/android','rora-frontend/ios','backend-logic','shared'])assert.equal(git('rev-parse','HEAD:'+path),git('rev-parse',base+':'+path),path);
for(const path of ['backend-logic','shared/contracts'])assert.equal(git('rev-parse','HEAD:'+path),git('rev-parse',server+':'+path));
const pre=read('pre-install.json'),post=read('preservation-final.json'),status=read('final-status.json');
assert.deepEqual(post.accountIds,['30']);
for(const key of ['accountIds','route','journalHash','rows','localStorage'])assert.deepEqual(pre[key],post[key],key);
for(const name of ['connect.sid','rora_push_install'])assert.deepEqual(pre.cookies.filter(c=>c.name===name),post.cookies.filter(c=>c.name===name),name);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
assert.equal(raw('font-before-restore.txt').trim(),'1.0');assert.equal(raw('font-final.txt').trim(),'1.0');
const artifacts=[['cp09-journeys-fixture',true,fixtureSource],['cp09-images',false,product]].map(([tag,fixture,source])=>{
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of ['__CP09_FULL__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','Fixture tasks','Hub access journey'])assert.equal(js.includes(marker),fixture,marker);
 return {path,sha256:sha(bytes),bytes:bytes.length,source,fixture,hostname:config.server.hostname};
});
assert.ok(raw('installed-fixture-apk.txt').includes(artifacts[0].sha256));assert.ok(raw('installed-apk.txt').includes(artifacts[1].sha256));
assert.ok(raw('signature-final.txt').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const r4=val('r4-final-fresh-list'),featureIndex=r4.requests.findIndex(r=>r.path.endsWith('/works/9002/feature'));
assert.ok(featureIndex>=0);assert.equal(r4.requests.filter(r=>r.path.endsWith('/works/9002/feature')).length,1);
assert.ok(r4.requests.slice(featureIndex+1).some(r=>r.method==='get'&&r.path.endsWith('/reader/works')&&r.response?.works?.find(w=>w.id===9002)?.reader?.featured===true));
assert.match(r4.text,/FEATURED\nA place for thought 2/);assert.match(val('r4-final-still-featured').text,/Remove from Featured/);assert.match(val('r4-final-panel-back').text,/^Command Panel/);
const r5=val('r5-final-resolved-queue'),decisions=r5.requests.filter(r=>r.method==='patch'&&r.path.endsWith('/moderation/reports/7'));
assert.equal(decisions.length,1);assert.equal(decisions[0].body.resolution_note,'Reviewed by the fixture moderator');
assert.match(val('r5-mod-resolved').text,/Report updated. The reported content has not changed/);
const decisionIndex=r5.requests.indexOf(decisions[0]),reads=r5.requests.slice(decisionIndex+1).filter(r=>r.method==='get'&&r.path.endsWith('/moderation/reports'));
assert.ok(reads.some(r=>r.params.status==='open'&&!r.response.reports.some(x=>x.id===7)));
assert.ok(reads.some(r=>r.params.status==='resolved'&&r.response.reports.some(x=>x.id===7&&x.status==='resolved')));
assert.ok(r5.requests.slice(decisionIndex+1).some(r=>r.method==='get'&&r.path.endsWith('/moderation/reports/7')&&r.response.report.resolution_note===decisions[0].body.resolution_note));
const actions=raw('actions.jsonl').trim().split('\n').map(s=>JSON.parse(s));
assert.ok(actions.some(a=>a.value?.tier==='operator'&&a.value?.fixtureTier==='mod'));
const h2=val('h2-final-restricted-policy'),edits=h2.requests.filter(r=>r.method==='patch'&&r.path.endsWith('/channels/2010'));
assert.equal(edits.length,1);assert.equal(edits[0].body.read_policy,'mod');assert.equal(edits[0].body.name,'general-cp09');
assert.match(h2.text,/general-cp09\n\nReading: mod. Posting: members/);
assert.ok(h2.requests.slice(h2.requests.indexOf(edits[0])+1).some(r=>r.path.endsWith('/channels/restricted')&&r.response.channels.some(ch=>ch.id===2010&&ch.name==='general-cp09'&&ch.read_policy==='mod')));
const h3=val('h3-final-withdrawn-fresh-history'),approvals=h3.requests.filter(r=>r.method==='patch'&&r.path.endsWith('/accessRequests/799')),withdrawals=h3.requests.filter(r=>r.method==='delete'&&r.path.endsWith('/channels/2000/grants/11'));
assert.equal(approvals.length,1);assert.equal(withdrawals.length,1);
assert.equal(approvals[0].response.grant.status,'active');assert.equal(withdrawals[0].response.grant.status,'revoked');
const state=r=>r.response?.recipe_state||r.response;
const approved=val('h3-approved-fresh-reopen').requests.filter(r=>r.path.endsWith('/recipeState')&&r.method==='get').at(-1);
assert.equal(state(approved).access_requests[0].status,'approved');assert.equal(state(approved).channel_grants.length,1);
const withdrawn=h3.requests.filter(r=>r.path.endsWith('/recipeState')&&r.method==='get').at(-1);
assert.equal(state(withdrawn).channel_grants.length,0);assert.equal(state(withdrawn).channel_grants_available,true);assert.equal(state(withdrawn).access_requests[0].status,'approved');
assert.match(val('h3-waiting-summary').text,/Channel requests waiting\n1/);assert.doesNotMatch(val('h3-final-summary').text,/Channel requests waiting\n1/);
assert.match(val('h3-withdrawn').text,/Channel access withdrawn/);assert.match(h3.text,/approved[\s\S]*No individual channel grants/);
const smoke=read('ordinary-smoke.json');assert.equal(smoke[0].value.fixture,false);assert.equal(smoke.at(-1).value.path,pre.route);assert.equal(smoke.at(-1).value.dialogs,0);
assert.match(raw('freeze.txt'),/9813\/9813 passed/);
const excluded=['r5-reopened-detail.png','h3-withdrawn-fresh-history.png','h2-policy-saved.png'];
const receipt={base,fixtureSource,product,server,sharedClientTree:git('rev-parse','HEAD:rora-frontend/src'),productUnchanged:true,freeze:'9813/9813',artifacts,
 restored:{...artifacts[1],lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalHash:post.journalHash,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(d=>d.host===c.host&&d.name===c.name&&d.hash===c.hash)).map(c=>c.name)},
 proofs:{R4:'One feature POST in final run; Exit Verse to Main, Enter, new works GET returns9002 featured; list and Remove from Featured shown; Back to panel.',R5:'Synthetic mod/operator; one decision PATCH with note; fresh open queue excludes7, resolved queue includes7; detail GET preserves note; truthful no-content-change receipt.',H2:'One PATCH2010 names general-cp09/read mod; fresh restricted GET returns same row and UI names saved policy.',H3:'Waiting1 -> request799; one approve PATCH -> fresh grant9000; one DELETE -> no active grants on fresh read; approved request remains history; waiting0.'},
 final:{fontScale:1,lock:null,forwards:null,keyboardShown:false,smoke:'PASS'},
 excludedCaptures:excluded.map(name=>({name,reason:'Harness attempt did not reach the named state; raw retained, not PASS evidence.'})),
 limits:['All writes use isolated memory fixtures. Fresh read means a new request, not database restart or live server persistence.','R5 concurrent second-device conflict is UNVERIFIED: no second-device fixture session in this chunk.','TalkBack and real accounts/deployed writes remain UNVERIFIED; no real account actions or settings changes.','Final iOS source/candidate and other CP09 gaps remain; no independent or owner acceptance.'],
 screenshots:readdirSync(root).filter(n=>n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,root))),excludedFromPass:excluded.includes(name)}))};
writeFileSync(new URL('android-install-receipt.json',root),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({restored:receipt.restored,preservation:receipt.preservation,proofs:receipt.proofs,final:receipt.final,screenshots:receipt.screenshots.length})+'\n');

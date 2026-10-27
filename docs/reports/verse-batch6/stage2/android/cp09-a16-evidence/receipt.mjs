import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const base=new URL('.',import.meta.url),raw=n=>readFileSync(new URL(n,base),'utf8').replace(/^\uFEFF/,''),read=n=>JSON.parse(raw(n)),sha=b=>createHash('sha256').update(b).digest('hex');
const pre=read('preservation-install-boundary.json'),post=read('preservation-final.json'),status=read('final-status.json');
assert.deepEqual(pre.accountIds,['30']);
for(const k of ['accountIds','journalHash','rows','localStorage','route'])assert.deepEqual(pre[k],post[k],k);
for(const name of ['connect.sid','rora_push_install'])assert.equal(pre.cookies.find(c=>c.name===name)?.hash,post.cookies.find(c=>c.name===name)?.hash,name);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
assert.equal(raw('font-final-scale.txt').trim(),'1.0');assert.equal(raw('font-restored-scale.txt').trim(),'1.0');
const product='c5ec369a4866483a3a44e06c0e2a4ca3f8c94ee2',tree=ref=>execFileSync('git',['rev-parse',`${ref}:rora-frontend/src`],{encoding:'utf8'}).trim();
const specs=[['cp09-final',false,product],['cp09-fixture',true,'d6c1b9228424e5bbccac24e3ecafeb7a7e1aed6c'],['cp09-fixture2',true,'eefa316932666b30512506f639f191cd21362900'],['cp09-fixture3',true,'e9d8e24f6751d26a6a3ad459137dc2a11f5b2a29']];
const artifacts=specs.map(([tag,fixture,source])=>{
 assert.equal(tree(product),tree(source));assert.equal(tree(product),tree('HEAD'));
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes),config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const scripts=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')),js=scripts.map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of ['__CP09_FULL__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','Fixture tasks'])assert.equal(js.includes(marker),fixture,marker);
 return {path,sha256:sha(bytes),bytes:bytes.length,source,fixture,hostname:config.server.hostname,javascriptAssets:scripts.length};
});
assert.equal(artifacts[0].sha256,'7816df39d3ab012cd59008f530940f63f7306454be062739423cfce8116ebc13');
assert.ok(raw('installed-apk.txt').includes(artifacts[0].sha256));
assert.ok(raw('signature-final.txt').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const val=n=>read(n+'.json').value,curator=val('curator-mixed-outcome');
assert.ok(curator.text.includes('Profile not saved.'));assert.ok(curator.text.includes("Favourite works couldn't be confirmed."));assert.ok(curator.text.includes('Your edits are kept.'));
assert.equal(curator.requests.filter(r=>r.path.endsWith('/reader/curator/me')&&r.method==='patch').length,1);
assert.equal(curator.requests.filter(r=>r.path.endsWith('/reader/curator/favourites')&&r.method==='put').length,1);
assert.ok(val('hub200-entry').active.startsWith('<h2'));assert.equal(val('hub200-entry').outer,0);
const hub=val('hub200-back');assert.ok(hub.text.includes('general CP09'));assert.equal(hub.requests.filter(r=>r.method==='patch').length,1);assert.ok(hub.requests.some(r=>r.method==='get'&&r.path.endsWith('/rooms')));
const create=val('hub-stage-create-back2');assert.ok(create.text.includes('CP09 stage'));assert.equal(create.requests.filter(r=>r.method==='post'&&r.path.endsWith('/rooms/1000/channels')).length,1);
const comments=val('comments-settled');assert.ok(comments.text.includes('Your change was not applied.'));assert.equal(comments.requests.filter(r=>r.method==='patch').length,1);assert.ok(comments.requests.some(r=>r.method==='get'));
assert.ok(val('reader-note-refused').text.includes('Note 2 was not accepted'));assert.ok(val('reader-note-refused').text.includes('No notes were saved'));
const actions=raw('actions.jsonl').trim().split('\n').map(JSON.parse),ordinary=read('ordinary-smoke.json');
assert.equal(ordinary.at(-1).value.path,pre.route);assert.equal(ordinary.at(-1).value.dialogs,0);assert.equal(ordinary[0].value.fixture,false);
const receipt={product,sharedClientTree:tree(product),base:'ac94b2ebbb88e879a5bf508e0aac6e415204a1ff',server:'2a31e55ec30759b0eb82c84332f706cba6caec33',artifacts,
 installed:{sha256:artifacts[0].sha256,lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalHash:post.journalHash,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(p=>p.host===c.host&&p.name===c.name&&p.hash===c.hash)).map(c=>({host:c.host,name:c.name,after:post.cookies.some(p=>p.name===c.name)?'changed':'absent from final disk snapshot'}))},
 font:{original:1.0,observed:1.08,restored:1.0,effectiveNormalRangeSteps:1,increaseInputs:2,restorationEvidence:['font-restored.png','font-restored-ui.json','font-final-scale.txt'],notClaimed:'OS 130%/200%; CSS200 full-host Hub is a separate proof'},
 proof:{nativeInputs:actions.filter(a=>a.evidence?.startsWith('native')).length,loggedEntries:actions.length,curator:'one profile PATCH422 and favourites PUT503; separate refusal/uncertainty, draft kept',hub:'full host CSS200 task heading; native keyboard field/Save; one PATCH plus fresh rooms and Back; Stage create POST and fresh list',comments:'one PATCH then GET; not applied; no resend',ordinary:'profile/menu/hardware Back; no real business writes'},
 screenshots:readdirSync(base).filter(n=>n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,base)))})),
 final:{lock:null,forwards:null,keyboardShown:false,fontScale:1.0},
 limits:['Memory transport only; no deployed persistence/phone-to-DB claim.','Native inputs/captures include failed and no-op attempts; counts are not passes.','CP09-A16-REPORT-SAFEAREA-01: Reader report title/close above viewport with keyboard at OS1.08.','CP09-SETUP-BACK-01: reference editor Back returns via Resources rather than Setup.','Per-acceptance missing proofs, OS Resources edit, target sizes and screen-reader order remain in cp09-a16-proof-table.md.','Final candidate awaits independent iPhone recheck/ios-source and final server-source. No owner acceptance or release claim.']};
writeFileSync(new URL('android-install-receipt.json',base),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({installed:receipt.installed,preservation:receipt.preservation,font:receipt.font,counts:receipt.proof,final:receipt.final})+'\n');

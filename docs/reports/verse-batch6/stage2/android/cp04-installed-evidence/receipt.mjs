import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const base=new URL('.',import.meta.url),read=n=>JSON.parse(readFileSync(new URL(n,base),'utf8').replace(/^\uFEFF/,''));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pre=read('pre-fixture.json'),post=read('final-ordinary.json'),status=read('final-status.json');
assert.deepEqual(pre.accountIds,['30']);assert.deepEqual(post.accountIds,pre.accountIds);
for(const key of ['journalHash','rows','localStorage','route'])assert.deepEqual(post[key],pre[key],key);
for(const name of ['connect.sid','rora_push_install'])assert.equal(post.cookies.find(c=>c.name===name)?.hash,pre.cookies.find(c=>c.name===name)?.hash,name);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
const artifacts=[];
for(const [tag,fixture,source] of [['cp04-final',false,'ff4525b8990aa0fa5422b4254e25ffefb7e6e2c9'],['cp04-fixture-final',true,'ff4525b8990aa0fa5422b4254e25ffefb7e6e2c9'],['cp04-fixture',true,'353ec6ad8']]) {
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');assert.equal(js.includes('__CP04_FIXTURE__'),fixture);
 if(!fixture){assert.equal(js.includes('__CP02_FIXTURE__'),false);assert.equal(js.includes('CP-04 isolated fixture'),false);}
 artifacts.push({path,sha256:sha(bytes),bytes:bytes.length,hostname:config.server.hostname,fixture,source});
}
assert.ok(readFileSync(new URL('installed-apk.txt',base),'utf8').includes(artifacts[0].sha256));
assert.ok(readFileSync(new URL('signature-final.txt',base),'utf8').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const actions=readFileSync(new URL('a16-actions.jsonl',base),'utf8').trim().split('\n').map(JSON.parse);
const samples=actions.flatMap(r=>r.value?[r.value]:[]),requests=samples.flatMap(r=>r.requests||[]);
const has=(method,url,predicate=()=>true)=>requests.some(r=>r.method===method&&r.url===url&&predicate(r.body));
for(const action of ['mute','unmute','set_role'])assert.ok(has('post','/verses/71/members/9703/moderate',b=>b.action===action));
assert.ok(has('post','/verses/71/members/9703/notes',b=>b.note==='Fixture note'));
assert.ok(has('get','/verses/71/audit/events'));
for(const action of ['remove_target','restore_target'])assert.ok(has('patch','/verses/71/moderation/reports/7',b=>b.resolution_action===action));
assert.ok(has('post','/verses/71/invites'));assert.ok(has('delete','/verses/71/invites/id/1002'));
assert.ok(samples.some(s=>s.notice?.some(n=>n.includes('Roles changed since you opened them'))&&s.value==='HelperXYZ'&&s.requests.filter(r=>r.method==='put').length===1&&s.requests.at(-1).method==='get'));
assert.ok(has('put','/verses/71/roles',b=>b.expectedRolesRevision==='3d95e9961008261f'&&b.roles.some(r=>r.id==='greeter')));
assert.ok(has('put','/verses/71/roles',b=>b.expectedRolesRevision==='50274c5d2dc5bf0f'&&b.removeRoleIds?.[0]==='helper'));
assert.ok(samples.some(s=>s.active==='INPUT'&&s.value==='HelperXYZ'&&s.title==='Helper'));
assert.ok(actions.some(a=>a.args?.[0]==='shot'&&a.file?.endsWith('a16-role-keyboard-fixed.png')&&a.screen.keyboardShown));
assert.ok(samples.some(s=>s.dialog?.includes?.('Keep editing?')&&s.value==='HelperZ'&&s.overflow===false));
assert.ok(samples.some(s=>s.text?.includes('Current access is unknown.')));
assert.ok(samples.some(s=>s.text?.includes('You can review reports but not decide them.')&&!s.controls.some(c=>c.text==='Resolve report')));
assert.deepEqual(samples.filter(s=>s.origin==='https://b6-reader-fixture.local').at(-1).operations,[]);
const receipt={source:artifacts[0].source,base:'b396a8ab60fe6fcd03a7ec69ff8b847114a2ba01',server:'8952c651ebfa1cb74326304c8f929cf4f1ac2646',sharedClientTree:execFileSync('git',['rev-parse',`${artifacts[0].source}:rora-frontend/src`],{encoding:'utf8'}).trim(),artifacts,
 installed:{sha256:artifacts[0].sha256,lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(p=>p.host===c.host&&p.name===c.name&&p.hash===c.hash)).map(c=>({host:c.host,name:c.name}))},
 proof:{nativeInputs:actions.filter(a=>a.evidence?.startsWith('native')).length,CAS:'one refusal -> GET -> explicit reapply retains concurrent Greeter -> explicit removal with expected revision',keyboard:'Before fix typing moved focus to H2; final build retains INPUT and shown keyboard after XYZ. Also Hub CSS200.',people:'native owner note -> filtered history; timeout -> end timeout; custom role selection -> confirmation -> fresh roster',reports:'Showcase resource remove+resolved -> restore action only -> exact detail reads; review-only tier has no decide controls',invites:'Hub create -> list -> native revoke confirmation -> DELETE -> fresh revoked list',access:'Hub failed grant projection says unknown',dirty:'Hardware Back dismisses keyboard first, then sheet; Keep retains HelperZ; Discard clears. CSS200.'},
 screenshots:readdirSync(base).filter(n=>n.startsWith('a16-')&&n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,base)))})),
 final:{lock:null,forwards:null,keyboardShown:false},
 limits:['Synthetic request adapter, not deployed backend or persisted database proof.','Phone paths not observed remain Pending in per-setting table.','Initial fixture people paths carry by exact source equality after the role-title-only product delta.','CSS200 is fixture text scaling, not OS scaling; 130% and population sweep remain CP09.','Invite page hardware Back belongs to the real host and is not implemented by the isolated fixture host; no full-host Back claim.','Ordinary smoke: launch/profile/menu/Back only, no real business writes.','iPhone/server round review and owner acceptance pending.']};
writeFileSync(new URL('android-install-receipt.json',base),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({installed:receipt.installed,preservation:receipt.preservation,nativeInputs:receipt.proof.nativeInputs,screenshots:receipt.screenshots.length,final:receipt.final})+'\n');

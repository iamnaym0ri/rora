import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const base=new URL('.',import.meta.url),read=n=>JSON.parse(readFileSync(new URL(n,base),'utf8').replace(/^\uFEFF/,''));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const source='54f37cf7c729852c2a9ba7bf402fdada4a810b52';
const fixtureProduct='9fe7be2d5d1e3688c6e84742566e4169717cb5e9';
const pre=read('pre-fixture.json'),post=read('final-ordinary.json'),status=read('final-status.json');
assert.deepEqual(pre.accountIds,['30']);assert.deepEqual(post.accountIds,pre.accountIds);
for(const key of ['journalHash','rows','localStorage','route'])assert.deepEqual(post[key],pre[key],key);
for(const name of ['connect.sid','rora_push_install'])assert.equal(post.cookies.find(c=>c.name===name)?.hash,pre.cookies.find(c=>c.name===name)?.hash,name);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
const artifacts=[];
for(const [tag,fixture,buildSource] of [['cp05-s223-final',false,source],['cp05-s223-fixture-picker',true,'3e1526834'],['cp05-s223-fixture-scroll',true,'b80e691be0517924f10d91d96786200156689a08']]){
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of ['__CP04_FIXTURE__','__CP05_FIXTURE__','CP-05 isolated fixture'])assert.equal(js.includes(marker),fixture,marker);
 assert.equal(execFileSync('git',['rev-parse',`${buildSource}:rora-frontend/src`],{encoding:'utf8'}).trim(),execFileSync('git',['rev-parse',`${fixture?fixtureProduct:source}:rora-frontend/src`],{encoding:'utf8'}).trim());
 artifacts.push({path,sha256:sha(bytes),bytes:bytes.length,hostname:config.server.hostname,fixture,source:execFileSync('git',['rev-parse',buildSource],{encoding:'utf8'}).trim()});
}
assert.equal(artifacts[0].sha256,'26a74c0fe0a2979028fb1a62bc0eb982e62c002797d9558790da1d6215270622');
const component='rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx';
assert.equal(execFileSync('git',['diff','--name-only',fixtureProduct,source,'--','rora-frontend/src'],{encoding:'utf8'}).trim(),component);
const beforeComponent=execFileSync('git',['show',`${fixtureProduct}:${component}`],{encoding:'utf8'});
const afterComponent=execFileSync('git',['show',`${source}:${component}`],{encoding:'utf8'});
// The only product delta after native proof is this previously unobserved handler.
const normalizedBefore=beforeComponent.replace(/onClick=\{async \(\) => \{\n          const pending = operation\.current\(\);[\s\S]*?\}\}>Open saved upload/,'onClick={openStoredUpload}>Open saved upload');
const normalizedAfter=afterComponent.replace(/  const openStoredUpload = async \(\) => \{[\s\S]*?(?=  const setFormField)/,'');
assert.equal(normalizedAfter,normalizedBefore,'observed product paths unchanged');
assert.ok(readFileSync(new URL('installed-apk.txt',base),'utf8').includes(artifacts[0].sha256));
assert.ok(readFileSync(new URL('signature-final.txt',base),'utf8').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const actions=readFileSync(new URL('a16-actions.jsonl',base),'utf8').trim().split('\n').map(JSON.parse);
const samples=actions.flatMap(r=>r.value?[r.value]:[]),requests=samples.flatMap(r=>Array.isArray(r.requests)?r.requests:[]);
const has=(method,url,predicate=()=>true)=>requests.some(r=>r.method===method&&r.url===url&&predicate(r.body));
assert.ok(has('post','/verses/71/resources',b=>b.title==='Native note'));
assert.ok(has('patch','/verses/71/resources/165',b=>b.title==='Native note edited'));
assert.ok(has('post','/verses/71/resources/165/links',b=>b.scope_type==='verse'));
assert.ok(has('post','/verses/71/resources/165/archive'));
assert.ok(has('patch','/verses/71/resources/165',b=>b.status==='active'));
assert.ok(has('delete','/verses/71/resources/165'));
const held=samples.find(s=>Array.isArray(s.requests)&&s.requests.filter(r=>r.method==='post'&&r.body?.file).length===2);
assert.ok(held);const uploads=held.requests.filter(r=>r.method==='post'&&r.body?.file);
assert.equal(uploads[0].operationId,uploads[1].operationId);assert.deepEqual(uploads[0].body,uploads[1].body);
assert.ok(held.requests.some(r=>r.method==='get'&&r.url.endsWith(`/operations/${uploads[0].operationId}`)));
assert.match(held.text,/Being checked/);assert.deepEqual(held.operations,[]);
for(const name of ['native-partial.json','native-refused.json']){const s=read(name);assert.equal(s.requests.filter(r=>r.method==='post').length,1);assert.ok(s.requests.some(r=>r.url.includes('/operations/')));assert.deepEqual(s.operations,[]);}
assert.match(read('native-partial.json').text,/Saved in the library\. Placement not attached\./);
assert.match(read('native-refused.json').text,/text is kept as a draft; nothing was resent/);
assert.ok(samples.some(s=>s.title==='Native recovery'&&s.body==='Retain native text.'));
assert.ok(samples.some(s=>Array.isArray(s.notice)&&s.notice[0]?.rect.top>=0&&s.notice[0]?.rect.bottom<700&&s.requests.filter(r=>r.method==='put').length===1));
assert.ok(has('put','/verses/71/roles',b=>b.expectedRolesRevision==='1111111111111111'&&b.roles.some(r=>r.label==='HelperXYZ')));
assert.ok(samples.some(s=>s.active==='INPUT'&&s.value==='HelperXYZQ'&&s.puts===1));
assert.ok(samples.some(s=>s.notes===0&&s.text.includes('previous report decision and its note stay unchanged')));
assert.ok(has('patch','/verses/71/moderation/reports/7',b=>JSON.stringify(b)==='{"resolution_action":"restore_target"}'));
assert.ok(samples.some(s=>s.reports?.find(r=>r.id===7)?.resolution_note==='Retain this decision note'&&s.text.includes('restoration confirmed')));
const ordinary=read('ordinary-smoke.json');assert.equal(ordinary.at(-1).value.path,pre.route);assert.equal(ordinary.at(-1).value.dialogs,0);
const receipt={source,fixtureProduct,deltaAfterNativeProof:'Only openStoredUpload now persists the text before settlement; two actual-handler tests cover success and storage failure. All observed handlers and rendering carry by normalized source equality; this handler remains physically unobserved.',base:'3c2f91942895f242e59778b71b66d96ba0c0dd0d',server:'ca65adb0097007a05613f67f26c7d18d42aa09a6',sharedClientTree:execFileSync('git',['rev-parse',`${source}:rora-frontend/src`],{encoding:'utf8'}).trim(),artifacts,
 installed:{sha256:artifacts[0].sha256,lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(p=>p.host===c.host&&p.name===c.name&&p.hash===c.hash)).map(c=>({host:c.host,name:c.name}))},
 proof:{nativeInputs:actions.filter(a=>a.evidence?.startsWith('native')).length,resources:'Native text create, edit, attach, archive, Restore, remove; receipts and fresh reads; no pending operation remains.',upload:'Native Android file picker selected only synthetic PNG; committed-held 503 -> status -> explicit same-key/body/File retry -> Being checked.',partial:'Native read-first settlement names missing placement, exactly one POST.',denied:'Native 403 settlement retains text; Continue reopens original title/body; exactly one POST.',roles:'400 refusal revealed beside Save; one PUT/CAS revision retained; typing retains INPUT and appends Q with no resend.',reports:'Resolved report Restore has zero note fields, action-only payload, prior note and decision retained.',ordinary:'Launch/profile/menu/hardware Back only, no real business writes.'},
 screenshots:readdirSync(base).filter(n=>n.startsWith('a16-')&&n.endsWith('.png')&&!['a16-resource-keyboard.png','a16-resource-keyboard-final.png'].includes(n)).map(name=>({name,sha256:sha(readFileSync(new URL(name,base)))})),
 final:{lock:null,forwards:null,keyboardShown:false,syntheticDownloadRemoved:true},
 limits:['Synthetic adapter and isolated origin; not a deployed backend or phone-to-disposable-DB proof.','Final fixture-only repairs preserved the exact product tree; earlier failed harness gestures are not passes. Native input count includes failed harness attempts.','Unobserved paths are named in the proof table; 130/200% OS scaling, population coverage and CP09 remain.','Role 409/CSS200 variants have browser evidence; new physical 200% refusal check remains for iMac/CP09.','Ordinary Main and real Verse business workflows were not exercised; no real writes.','iPhone/server independent review, dependency deployment and owner acceptance remain.','One screenshot with personal keyboard clipboard is excluded; another before-harness-fix image is retained as failure evidence, not a passing capture.']};
writeFileSync(new URL('android-install-receipt.json',base),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({installed:receipt.installed,preservation:receipt.preservation,nativeInputs:receipt.proof.nativeInputs,screenshots:receipt.screenshots.length,final:receipt.final})+'\n');

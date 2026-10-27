import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const base=new URL('.',import.meta.url),read=p=>JSON.parse(readFileSync(p,'utf8').replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const pre=read('C:/rw/verse-s2-out/cp0607-preinstall.json'),post=read('C:/rw/verse-s2-out/cp0607-final.json'),status=read(new URL('final-status.json',base));
assert.deepEqual(pre.accountIds,['30']);
for(const key of ['accountIds','journalHash','rows','localStorage','route'])assert.deepEqual(post[key],pre[key],key);
for(const name of ['connect.sid','rora_push_install'])assert.equal(post.cookies.find(c=>c.name===name)?.hash,pre.cookies.find(c=>c.name===name)?.hash,name);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
const source='3babc0ea752ce4f7ecde34bbc06ff8ddae8cbe08',fixtureSource='4dab1cf6357e200c1cbd6db42f3d4cb97b649280';
const tree=ref=>execFileSync('git',['rev-parse',`${ref}:rora-frontend/src`],{encoding:'utf8'}).trim();
assert.equal(tree(source),tree(fixtureSource));assert.equal(tree(source),tree('HEAD'));
const artifacts=[];
for(const [tag,fixture,commit] of [['cp0607-final',false,source],['cp0607-fixture-proof',true,fixtureSource]]){
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of ['__CP0607_FIXTURE__','__CP05_FIXTURE__','CP-06/07 isolated fixture'])assert.equal(js.includes(marker),fixture,marker);
 artifacts.push({path,sha256:sha(bytes),bytes:bytes.length,hostname:config.server.hostname,fixture,source:commit});
}
assert.equal(artifacts[0].sha256,'521c24756d72fe1e318bf70566a1f0fe64f1ae914816c81c62ddd2808818ed5f');
assert.ok(readFileSync(new URL('installed-apk.txt',base),'utf8').includes(artifacts[0].sha256));
assert.ok(readFileSync(new URL('signature-final.txt',base),'utf8').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const actions=readFileSync(new URL('a16-actions.jsonl',base),'utf8').trim().split('\n').map(JSON.parse),samples=actions.flatMap(r=>r.value?[r.value]:[]);
const comments=samples.find(s=>s.disabled===false&&s.text?.includes('Your change was not applied.'));
assert.ok(comments);assert.deepEqual(comments.operations,[]);assert.equal(comments.requests.filter(r=>r.method==='patch').length,1);
const range=samples.find(s=>s.count===64&&s.target&&s.reads?.length===4);assert.ok(range);assert.ok(range.target.top>0&&range.target.bottom<732);assert.equal(range.reads.filter(r=>r.params?.cursor==='50').length,2);
const draft=samples.find(s=>s.text?.includes('Choose the file again before saving this draft.')&&s.inputs);assert.ok(draft);assert.ok(draft.inputs.some(i=>i.value==='Saved fixture upload'));assert.ok(!draft.text.includes('Remove it here'));assert.ok(draft.requests.every(r=>r.method==='get'));
const admission=samples.find(s=>s.text?.includes("Its check hasn't started")&&s.text?.includes('Check status unavailable'));assert.ok(admission);for(const text of ['Awaiting review','Not accepted','Withdrawn'])assert.ok(admission.text.includes(text));
const hub=samples.find(s=>s.text?.includes('#generalXYZ')&&s.text.includes('Your rooms'));assert.ok(hub);assert.equal(hub.requests.filter(r=>r.method==='patch').length,1);assert.ok(hub.requests.some(r=>r.freshRooms?.[0]?.channels?.[0]?.name==='generalXYZ'));
assert.ok(samples.some(s=>s.text?.includes('2 of 6 complete · 3 remaining · 1 not checked')&&s.text.includes('Do this in the Verse.')));
assert.ok(samples.some(s=>s.text?.includes("We can't vouch for this Verse right now.")));
assert.ok(samples.some(s=>s.text?.includes('Only public information is shown here.')&&s.requests.length===0));
assert.ok(samples.some(s=>Array.isArray(s.requests)&&s.requests.some(r=>r.intent==='OPEN_COMMAND_PANEL'&&r.payload?.initialSection==='resources'&&r.payload.resourceAction==='create')));
const ordinary=read(new URL('ordinary-smoke.json',base));assert.equal(ordinary.at(-1).value.path,pre.route);assert.equal(ordinary.at(-1).value.dialogs,0);
const receipt={source,fixtureSource,server:'2a31e55ec30759b0eb82c84332f706cba6caec33',sharedClientTree:tree(source),artifacts,
 installed:{sha256:artifacts[0].sha256,lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(p=>p.host===c.host&&p.name===c.name&&p.hash===c.hash)).map(c=>({host:c.host,name:c.name}))},
 proof:{nativeInputs:actions.filter(a=>a.evidence?.startsWith('native')).length,comments:'one PATCH, GET different current value, settled journal, toggle enabled',resources:'page2 detail quiet refresh re-fetches both pages; Back item61 same visible anchor; saved upload text draft retains title, stale receipt absent, no resend',admission:'installed labels from exact supplied S2-26 admission states; not a live admission claim',hub:'native name edit, one PATCH, freshRooms, hardware Back list shows saved name; keyboard did not autofocus',information:'Reader Overview, real serializer Insights, stale Health and technical details, authored/technical Activity and hardware Back, Setup count/null command, visitor About no privileged read',showcase:'statement origin hook return only; Add material opens resource create entry; full editor/write not mounted',ordinary:'profile/menu/hardware Back; no real business writes'},
 screenshots:readdirSync(base).filter(n=>n.startsWith('a16-')&&n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,base)))})),
 final:{lock:null,forwards:null,keyboardShown:false},
 limits:['Fixture transport is memory-only; no deployed persistence or phone-to-disposable-DB claim.','CP0607-A16-HARNESS-01: fixture portal uses full viewport, keyboard overlays it; Save required dismissing keyboard. Full-host keyboard proof remains CP09, not certified.','Full Reader/Showcase editors and Main projections remain source/fixture gaps; return harness is not a full runtime proof.','Fixture CSS200 request does not certify OS text scaling; no phone setting changed.','Early fixture launcher attempts were obstructed or hit system Home; successive fixture-only repairs retain identical product tree. Failed attempts remain failures.','CP06-INFO-LEGACY-01 legacy intent delegation deferred because frozen handler body would change.','Independent iMac/server review, backend deployment and owner acceptance remain.']};
writeFileSync(new URL('android-install-receipt.json',base),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({installed:receipt.installed,preservation:receipt.preservation,nativeInputs:receipt.proof.nativeInputs,screenshots:receipt.screenshots.length,final:receipt.final})+'\n');

import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root=new URL('.',import.meta.url);
const raw=n=>readFileSync(new URL(n,root),'utf8').replace(/^\uFEFF/,''),read=n=>JSON.parse(raw(n)),val=n=>read(n+'.json').value;
const sha=b=>createHash('sha256').update(b).digest('hex'),git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const base='3e5fa665f8418f34dca802e6d0e4810d6217572c',product='b2ebe9bcfaef7941a818a50f403628941c6f1ea1',server='5f938b1e404fe4aa74aef1602b747cb0bb70eb19';
assert.deepEqual(git('diff','--name-only',base,product,'--','rora-frontend/src').split('\n'),['rora-frontend/src/blocks/features/actionSheetBlock.jsx']);
for(const path of ['rora-frontend/src/main','rora-frontend/android','rora-frontend/ios','backend-logic','shared'])assert.equal(git('rev-parse',product+':'+path),git('rev-parse',base+':'+path),path);
for(const path of ['backend-logic','shared/contracts'])assert.equal(git('rev-parse',product+':'+path),git('rev-parse',server+':'+path),path);
const pre=read('pre-install.json'),post=read('preservation-final.json'),status=read('final-status.json');
for(const key of ['accountIds','route','journalHash','rows','localStorage'])assert.deepEqual(pre[key],post[key],key);
for(const name of ['connect.sid','rora_push_install'])assert.deepEqual(pre.cookies.filter(c=>c.name===name),post.cookies.filter(c=>c.name===name),name);
assert.deepEqual(post.accountIds,['30']);assert.equal(post.rows.length,0);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);assert.equal(raw('font-final.txt').trim(),'1.0');
const signer='2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556';assert.ok(raw('signature-final.txt').includes(signer));
const markers=['__CP09_FULL__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','Fixture tasks'];
function artifact(tag,source,installedRecord,fixture=true){
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of markers)assert.equal(js.includes(marker),fixture,`${tag}: ${marker}`);
 if(!fixture){assert.ok(js.includes('The owner can approve or decline it.'));assert.ok(!js.includes('The owner has been notified'));}
 const hash=sha(bytes);if(installedRecord)assert.ok(raw(installedRecord).includes(hash),tag);
 return {path,sha256:hash,bytes:bytes.length,source:git('rev-parse',source),fixture,hostname:config.server.hostname,installed:!!installedRecord};
}
const first={source:git('rev-parse','350eb9ce1'),sha256:'0668a56e6420d94cf3a8f85a25031a1c4259623031d76803f9465d88dcf28bde',fixture:true,installed:true,installedRecord:'installed-fixture-first.txt',limit:'Original named APK path was reused by the ordinary build; the installed-device hash receipt remains. No claim that the old binary is still retained.'};
assert.ok(raw(first.installedRecord).includes(first.sha256));
const artifacts=[first,
 artifact('cp09-settings-pack','fe3dcc710',null),
 artifact('cp09-settings-final','a409bbaed','installed-fixture-second.txt'),
 artifact('cp09-settings-host','192ba1a64','installed-fixture-third.txt'),
 artifact('cp09-settings-complete','98ca424fa','installed-fixture-fourth.txt'),
 artifact('cp09-settings-access','01f4cd266','installed-fixture-fifth.txt'),
 artifact('cp09-settings-ordinary',product,'installed-ordinary.txt',false)];
const path=r=>r.path||r.url,method=r=>r.method?.toLowerCase();
const select=(v,m,end)=>v.requests.filter(r=>method(r)===m&&path(r).endsWith(end));
const freshAfter=(v,mutation,end)=>assert.ok(v.requests.slice(v.requests.indexOf(mutation)+1).some(r=>method(r)==='get'&&path(r).endsWith(end)),`fresh read ${end}`);
const roles=val('row38-roles-checked'),roleWrite=select(roles,'put','/roles');assert.equal(roleWrite.length,1);freshAfter(roles,roleWrite[0],'/roles');
assert.match(roles.text,/The saved roles match your change/);assert.match(roles.text,/settledHelper/);
for(const mode of ['default','library_only']){
 const v=val(`row61-${mode}-fresh`),writes=select(v,'post','/resource-packs/guide/import');assert.equal(writes.length,1);const w=writes[0];
 assert.equal(w.body.mode,mode);assert.equal(w.response.createdResources.length,2);assert.equal(w.response.createdLinks.length,mode==='default'?2:0);freshAfter(v,w,'/resources/pack-0');
}
const curator=val('row76-fresh');assert.equal(select(curator,'patch','/reader/curator/me').length,1);const favourite=select(curator,'put','/reader/curator/favourites');assert.equal(favourite.length,1);freshAfter(curator,favourite[0],'/recipeState');assert.match(curator.text,/Curator favourites\n1/);
const reference=val('row62-fresh'),referenceWrite=select(reference,'post','/resources');assert.equal(referenceWrite.length,1);freshAfter(reference,referenceWrite[0],'/resources/cp09-material');
for(const [name,end] of [['row84-fresh','/restore'],['row85-settled','/leave']]){const v=val(name),writes=select(v,'post',end);assert.equal(writes.length,2,name);assert.deepEqual(writes[0].body,writes[1].body,name);}
const reports=val('row39-fresh'),decision=select(reports,'patch','/moderation/reports/7');assert.equal(decision.length,1);freshAfter(reports,decision[0],'/moderation/reports/7');
const smoke=read('ordinary-smoke.json');assert.equal(smoke[0].value.fixture,false);assert.equal(smoke.at(-1).value.path,pre.route);assert.equal(smoke.at(-1).value.dialogs,0);assert.equal(smoke.at(-1).value.overflow,false);
assert.match(raw('freeze-after-copy.txt'),/9813\/9813 passed/);assert.match(raw('fixture-tests-complete2.txt'),/pass 16/);assert.match(raw('access-receipt-after.txt'),/pass 4/);
const mapping=read('row-map.json');assert.equal(mapping.rows.length,93);assert.deepEqual(mapping.counts.all.a16,{'P':69,'P½':23,'—':1});
const excluded={
 'attempt-row21-no-back.png':'Initial wrapper lacked a native Back binding; not a product Back proof.',
 'row70-detached-fresh.png':'Earlier fixture retained detached add-on in attached list; superseded by row70-final-fresh.',
 'row76-back.png':'Dismissed keyboard only; actual navigation is row76-final-back.'
};
const receipt={base,product,server,sharedClientTree:git('rev-parse',product+':rora-frontend/src'),fixtureProductTree:git('rev-parse',base+':rora-frontend/src'),freeze:'9813/9813',
 productDelta:['actionSheetBlock.jsx: pending channel-access receipt only; native flow still unverified, component 4/4'],artifacts,
 restored:{...artifacts.at(-1),lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signer,signingPreserved:true},
 preservation:{accountIds:post.accountIds,route:post.route,durableRows:post.rows.length,journalHash:post.journalHash,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(d=>d.name===c.name&&d.host===c.host&&d.hash===c.hash)).map(c=>({name:c.name,state:post.cookies.some(d=>d.name===c.name)?'changed':'absent at final read'}))},
 final:{fontScale:1,lock:null,forwards:null,keyboardShown:false,smoke:'PASS'},
 counts:mapping.counts,proofTable:'../cp09-settings-a16-table.md',
 evidenceChecks:['Only one product source file changed; Main/native/backend/shared equality','Final ordinary APK hash equals installed hash; localhost and fixture markers absent; new receipt copy present','Final fixture and three predecessor APK hashes equal installed-device records; unused pack artifact explicitly not installed','Account30/session/push/storage/durable journal preserved at ordinary boundaries','Lost role save has one PUT and fresh GET; confirmed values without resend','Both pack import modes return two resources and 2/0 placements, followed by detail GET','Curator favourite mutation followed by recipeState GET and local editor reopen, NOT independent runtime GET (row76 partial); reference creation followed by detail GET','Restore/Leave retries preserve exact payload; lost report decision uses one PATCH and fresh detail GET','All93 rows have named capture sets and explicit pending paths; independent columns carried'],
 limits:['Native fixtures use memory state and synthetic identities. Fresh GET does not prove database restart or production persistence.','Rows23,67,68 and every P½ limitation remain as in the table; no phone certification of the corrected row23 receipt.','Second-device conflict, TalkBack, real-account/deployed writes, release prerequisites and final iOS source remain unverified.','Component-host captures do not approve full-host styling/keyboard/confirmation; Reader invite wrapper used native fallback confirm.','First fixture binary overwritten at its old path; original installed hash receipt retained.','No production access/deploy, real business writes, account switch or network/OS setting change.'],
 screenshots:readdirSync(root).filter(n=>n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,root))),excludedFromPass:excluded[name]||false}))};
writeFileSync(new URL('android-install-receipt.json',root),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({restored:receipt.restored.sha256,preservation:receipt.preservation,final:receipt.final,counts:receipt.counts.all,screenshots:receipt.screenshots.length})+'\n');

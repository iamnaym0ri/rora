import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root=new URL('.',import.meta.url),raw=n=>readFileSync(new URL(n,root),'utf8').replace(/^\uFEFF/,''),read=n=>JSON.parse(raw(n));
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const product='741bef2a72ad8a29aad5e3dfd4817e2173afebf7',base='112bb58f0092d1f3b385f3eb8dd3d37beddaa8b0',server='5f938b1e404fe4aa74aef1602b747cb0bb70eb19';
assert.equal(git('rev-parse','HEAD:rora-frontend/src'),git('rev-parse',product+':rora-frontend/src'));
for(const path of ['backend-logic','shared/contracts'])assert.equal(git('rev-parse',product+':'+path),git('rev-parse',server+':'+path));
for(const path of ['rora-frontend/src/main','rora-frontend/src/commands/ConfirmDestructiveDialog.jsx','rora-frontend/ios','rora-frontend/android'])assert.equal(git('rev-parse',product+':'+path),git('rev-parse',base+':'+path));
const pre=read('pre-fixture-install.json'),post=read('preservation-final.json'),status=read('final-status.json');
assert.deepEqual(pre.accountIds,['30']);assert.deepEqual(post.accountIds,['30']);
for(const key of ['accountIds','route','journalHash','rows','localStorage'])assert.deepEqual(post[key],pre[key],key);
for(const name of ['connect.sid','rora_push_install'])assert.deepEqual(pre.cookies.filter(c=>c.name===name),post.cookies.filter(c=>c.name===name),name);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
assert.equal(raw('font-original.txt').trim(),'1.0');assert.equal(raw('font-final.txt').trim(),'1.0');
const artifacts=[['cp09-images-fixture',true],['cp09-images',false]].map(([tag,fixture])=>{
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of ['__CP09_FULL__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','Fixture tasks','image-network'])assert.equal(js.includes(marker),fixture,marker);
 return {path,sha256:sha(bytes),bytes:bytes.length,source:product,fixture,hostname:config.server.hostname};
});
assert.ok(raw('installed-fixture-apk.txt').includes(artifacts[0].sha256));assert.ok(raw('installed-apk.txt').includes(artifacts[1].sha256));
assert.ok(raw('signature-final.txt').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const native=Object.fromEntries(['failures','states','lifecycle'].map(group=>[group,read('native-'+group+'.json')]));
assert.deepEqual(Object.values(native).map(rows=>rows.length),[21,11,4]);
for(const rows of Object.values(native))for(const row of rows){assert.equal(row.requests.filter(r=>r.method!=='get').length,0,row.name);}
for(const name of ['503','404','network','unknown']){
 const rows=native.failures.filter(r=>r.name.startsWith(name+'-'));
 for(const r of rows.filter(r=>/unavailable|held/.test(r.name))){assert.match(r.error,/could not be loaded/);assert.doesNotMatch(r.text,/Not set/);assert.ok(r.slots.every(s=>s.disabled));assert.equal(r.editor,false);}
 const ready=rows.find(r=>r.name.endsWith('-editor-ready'));assert.equal(ready.editor,true);assert.equal(ready.error,undefined);
 assert.equal(rows.at(-1).editor,false);
}
for(const [name,copy] of [['checking','being checked'],['review','awaiting review'],['refused','not approved']])assert.ok(native.states.find(r=>r.name===name+'-editor').text.includes(copy));
for(const [name,label] of [['leave','Leave Fixture community'],['archive','Archive Fixture community']])assert.ok(native.lifecycle.find(r=>r.name===name+'-confirm').text.includes(label));
const smoke=read('ordinary-smoke.json');assert.equal(smoke[0].value.fixture,false);assert.equal(smoke.at(-1).value.path,pre.route);assert.equal(smoke.at(-1).value.dialogs,0);
const cookiesChanged=pre.cookies.filter(c=>!post.cookies.some(d=>d.host===c.host&&d.name===c.name&&d.hash===c.hash)).map(c=>({name:c.name,after:post.cookies.some(d=>d.name===c.name)?'changed':'absent'}));
const receipt={product,base,server,sharedClientTree:git('rev-parse',product+':rora-frontend/src'),artifacts,installed:{...artifacts[1],lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalHash:post.journalHash,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookiesChanged},
 native:{captures:36,readFailureCaptures:21,stateCaptures:11,lifecycleCaptures:4,businessWrites:0,origin:'https://b6-reader-fixture.local',syntheticAccount:999072,OSFontScale:1},
 results:{'CP09-A16-IMAGE-READ-01':'source-fixed with A16 fixture observation','UX-ALL-LIFE-01':'source-fixed with A16 fixture observation',S4:'PASS for named image read/status/next-action fixtures; historical failure retained',tests:'13/13 plus40/40 consumers; base negative2pass/11fail',freeze:'9813/9813 unchanged'},
 final:{lock:null,forwards:null,keyboardShown:false,fontScale:1},
 limits:['Independent iPhone review and finalios-source pending.','TalkBack, second device, real accounts and deployed writes UNVERIFIED.','Native image checks are in the isolated component host, not a real upload/picker/worker journey.','No complete CP09, release, or owner acceptance.'],
 screenshots:readdirSync(root).filter(n=>n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,root)))}))};
writeFileSync(new URL('android-install-receipt.json',root),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({installed:receipt.installed,preservation:receipt.preservation,native:receipt.native,results:receipt.results,final:receipt.final})+'\n');

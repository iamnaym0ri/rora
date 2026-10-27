import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {readZip,entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root=new URL('.',import.meta.url),raw=n=>readFileSync(new URL(n,root),'utf8').replace(/^\uFEFF/,''),read=n=>JSON.parse(raw(n)),val=n=>read(n+'.json').value;
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const product='96b873335672b6da223dc8134faae49f0341d7d0',base='5239afffb9bb6fefd2f1b51380a2ac93635fb510',server='5f938b1e404fe4aa74aef1602b747cb0bb70eb19';
assert.equal(git('rev-parse',product+':rora-frontend/src'),git('rev-parse','HEAD:rora-frontend/src'));
for(const path of ['backend-logic','shared/contracts'])assert.equal(git('rev-parse',product+':'+path),git('rev-parse',server+':'+path));
const pre=read('pre-fixture.json'),post=read('preservation-after.json'),status=read('final-status.json');
assert.deepEqual(post.accountIds,['30']);
for(const key of ['accountIds','route','journalHash','rows','localStorage'])assert.deepEqual(post[key],pre[key],key);
for(const name of ['connect.sid','rora_push_install'])assert.equal(pre.cookies.find(c=>c.name===name)?.hash,post.cookies.find(c=>c.name===name)?.hash,name);
for(const [file,value] of [['font-original-scale.txt','1.0'],['font-raised.txt','1.08'],['font-restored-scale.txt','1.0'],['font-final-scale.txt','1.0']])assert.equal(raw(file).trim(),value);
assert.equal(status.lock,null);assert.equal(status.forwards,null);assert.equal(status.screen.keyboardShown,false);
const specs=[['cp09-targets-fixture',true,'4172810de'],['cp09-targets-fixture-final',true,product],['cp09-targets-fixture3',true,'e33ccdb93'],['cp09-targets-fixture4',true,'04941dd1c'],['cp09-targets-final',false,product]];
const artifacts=specs.map(([tag,fixture,source])=>{
 const path=`C:/rw/verse-s2-out/s2-${tag}.apk`,bytes=readFileSync(path),entries=readZip(bytes);
 const config=JSON.parse(entryBytes(bytes,entries.find(e=>e.name==='assets/capacitor.config.json')));
 const js=entries.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString('utf8')).join('\n');
 assert.equal(config.server.hostname,fixture?'b6-reader-fixture.local':'localhost');
 for(const marker of ['__CP09_FULL__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','Fixture tasks'])assert.equal(js.includes(marker),fixture);
 return {path,sha256:sha(bytes),bytes:bytes.length,source:git('rev-parse',source),fixture,hostname:config.server.hostname};
});
assert.ok(raw('installed-apk.txt').includes(artifacts.at(-1).sha256));
assert.ok(raw('signature-final.txt').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const targets=readdirSync(root).filter(n=>n.endsWith('-targets.json')).map(file=>{const v=read(file);return {file,at:v.at,pid:v.pid,root:v.value.root,count:v.value.controls.length,below44:v.value.below44,below48:v.value.below48.length};});
const raised=targets.filter(t=>t.file.includes('-108-'));assert.equal(raised.length,63);
const nested=targets.filter(t=>t.file.startsWith('extra-100-'));assert.equal(nested.length,27);
for(const row of [...raised,...nested,...targets.filter(t=>t.file.startsWith('final-100-'))])assert.equal(row.below44.length,0,row.file);
const duplicate=val('duplicate-role-refused');assert.match(duplicate.text,/Two roles have the same identity/);assert.equal(duplicate.requests.filter(r=>r.method==='put').length,1);
assert.equal(duplicate.requests.find(r=>r.method==='put').body.expectedRolesRevision,'1111111111111111');
const unknown=val('unknown-role-refused');assert.match(unknown.text,/This role is no longer available/);assert.equal(unknown.requests.filter(r=>r.method==='post').length,1);
assert.equal(val('unknown-role-state').data.members.find(m=>m.subaccount_id===9703).custom_role,null);
const material=val('material-final-fresh-detail'),shelf=val('material-final-wall-shelf');
assert.match(material.text,/Where it’s used\nVerse library/);assert.match(shelf.text,/STUDIO MATERIALS[\s\S]*CP09 final materials/);
const writes=shelf.requests.filter(r=>r.method==='post'&&r.path.endsWith('/resources'));assert.equal(writes.length,1);assert.equal(writes[0].body.scope_type,'verse');
assert.ok(shelf.requests.filter(r=>r.method==='get'&&r.path.endsWith('/resources')&&r.params?.scope_type==='verse').length>=2);
assert.match(val('leave4-receipt').text,/You left White Cube homeRail V2/);assert.equal(val('leave4-main').route,'/main/verses');
assert.doesNotMatch(val('leave4-main').text,/White Cube homeRail V2/);assert.match(val('leave4-library').text,/White Cube homeRail V2/);
const rejoin=val('leave4-rejoined-state');assert.deepEqual(rejoin.persona,val('leave4-persona-before'));assert.equal(rejoin.left,false);assert.equal(rejoin.rejoined,true);
assert.equal(rejoin.requests.filter(r=>r.method==='post'&&r.path==='/rora/main/verses/leave').length,1);
// Preview's existing defaultSurface=feed routes the rejoined Verse to /feed.
assert.equal(val('leave4-persona-restored').route,'/verse/gallery-homerail-whitecube-owner-v2/feed');assert.match(val('leave4-persona-restored').text,/Mara Vale/);
const population=read('population.json'),native=read('population-native.json');assert.equal(population.rows.length,72);assert.equal(native.length,30);
const layouts=['reading_room','broadsheet','ink_archive','switchboard','stage_forward_rail','community_map','homeRail','cabinet','promenade'];
native.slice(0,9).forEach((row,index)=>assert.ok(JSON.stringify(row.layout).includes(layouts[index]),row.label));
for(const row of native){
 if(/visitor|revoked/.test(row.label)){assert.equal(row.menu,false);assert.equal(row.requests.filter(r=>r.path.endsWith('/runtime')).length,0);}
 if(/no_analytics|resource_manager|partial_moderation/.test(row.label))assert.ok(!row.panel.includes('\nInsights\n'),row.label);
}
const smoke=read('ordinary-smoke.json');assert.equal(smoke[0].value.fixture,false);assert.equal(smoke.at(-1).value.path,pre.route);assert.equal(smoke.at(-1).value.dialogs,0);
const receipt={product,base,server,sharedClientTree:git('rev-parse',product+':rora-frontend/src'),backendTree:git('rev-parse',product+':backend-logic'),contractsTree:git('rev-parse',product+':shared/contracts'),artifacts,
 installed:{...artifacts.at(-1),lastUpdateTime:status.rora.lastUpdateTime,fixtureAbsent:true,signingPreserved:true},
 preservation:{accountIds:post.accountIds,rows:post.rows.length,journalHash:post.journalHash,journalEqual:true,localStorageEqual:true,sessionEqual:true,pushCookieEqual:true,route:post.route,cookieChanges:pre.cookies.filter(c=>!post.cookies.some(d=>d.host===c.host&&d.name===c.name&&d.hash===c.hash)).map(c=>({name:c.name,after:post.cookies.some(d=>d.name===c.name)?'changed':'absent from final disk snapshot'}))},
 font:{original:1,observed:1.08,restored:1,effectiveNormalRangeSteps:1},
 proof:{targets:{raisedCaptures:63,defaultNestedCaptures:27,under44:0,criterion:'Accepted44px; universal48dp remains failed'},roles:'Duplicate identity and unknown role: one request each, refusal in place, unknown assignment unchanged',material:'One scoped create; fresh detail/placement; wall shelf GET and visible title',leave:'One leave; Main Joined removes row; Library preview Join; same persona. Join POST enter plus normal runtime enter read/open are separate observed requests.',population:{sourceFixtureRows:72,nativeEntryRecords:30,allNineLayouts:true,limits:'Inventory, not 72 installed journeys or every write/error path'},ordinary:'Profile menu + native Back only'},
 targets,final:{lock:null,forwards:null,keyboardShown:false,fontScale:1},
 limits:['All mutations use isolated memory fixtures; no production or installed-backend write proof.','Image503/404 reads show unknown slots as Not set; S4 next-action/current-value clause remains partial, P2 proposed.','TalkBack, second-device conflict, real-account/deployed writes and all other explicit CP09 gaps remain unverified.','Main target sizes are outside this Verse-only correction; the raw Main captures are integration evidence, not part of the CP target pass.','Final iOS source and candidate pending; no owner acceptance or release claim.'],
 screenshots:readdirSync(root).filter(n=>n.endsWith('.png')&&n!=='ordinary-before.png').map(name=>({name,sha256:sha(readFileSync(new URL(name,root)))}))};
writeFileSync(new URL('android-install-receipt.json',root),JSON.stringify(receipt,null,2)+'\n');
writeFileSync(new URL('target-inventory.json',root),JSON.stringify(targets,null,2)+'\n');
process.stdout.write(JSON.stringify({installed:receipt.installed,preservation:receipt.preservation,font:receipt.font,proof:receipt.proof,final:receipt.final})+'\n');

import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readZip, entryBytes} from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const root=new URL('.',import.meta.url), hash=b=>createHash('sha256').update(b).digest('hex');
const source='f02d252d59dccdc2b92b4cc285495b340b8ee91f';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),source);
assert.equal(git('diff','--name-only',source,'--','rora-frontend','shared','backend-logic'),'');
const inputs=[
 [source,'docs/reports/verse-batch6/stage2/release-proposal-stage2.md','d49f30f8727c493d33302307892ab2162ef31f912b78129ae40f878c94d87129'],
 [source,'docs/reports/verse-batch6/stage2/evidence/s2-r2-turn43-assembly.txt','99a78ffa5af293fbfce207da697d83fe5c368204bb6513574a51d7f0f06c8fe4'],
 ['61070e35f136dcac31de3534379e773ee3762b1f','docs/reports/verse-batch6/stage2/server/deploy-verified-stage2.md','2b75f9f0b62e196ba8376053baf5266a98cbcfa7b9169290dd9d39ff558a0e8d'],
 ['61070e35f136dcac31de3534379e773ee3762b1f','docs/reports/verse-batch6/stage2/evidence/release-application-stage2.md','676302a2109fff2c57e9c52e4d89a366db0f041413e87b82bfe61bd78616458a']
];
for(const [ref,path,expected] of inputs)assert.equal(hash(execFileSync('git',['show',`${ref}:${path}`])),expected,path);
const path='C:/rw/verse-s2-out/s2-release-r2-f02d252d.apk',bytes=readFileSync(path),zip=readZip(bytes);
const config=JSON.parse(entryBytes(bytes,zip.find(e=>e.name==='assets/capacitor.config.json')));
assert.equal(config.appId,'com.rorasocial.app');assert.equal(config.server.hostname,'localhost');assert.equal(config.server.cleartext,false);
const js=zip.filter(e=>e.name.startsWith('assets/public/')&&e.name.endsWith('.js')).map(e=>entryBytes(bytes,e).toString()).join('\n');
for(const marker of ['__CP09_FULL__','__CP04_FIXTURE__','__CP05_FIXTURE__','__CP0607_FIXTURE__','b6-reader-fixture.local'])assert.equal(js.includes(marker),false,marker);
let checked=0;
function checkDir(dir,sub=''){for(const e of readdirSync(dir,{withFileTypes:true})){const rel=sub+e.name;if(e.isDirectory())checkDir(dir+'/'+e.name,rel+'/');else{const z=zip.find(x=>x.name==='assets/public/'+rel);assert.ok(z,rel);assert.equal(hash(entryBytes(bytes,z)),hash(readFileSync(dir+'/'+e.name)),rel);checked++;}}}
checkDir('rora-frontend/dist-mobile');
const signer='2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556';
for(const name of ['signature-before.txt','signature-r2.txt'])assert.ok(readFileSync(new URL(name,root),'utf8').includes(signer),name);
const legal=JSON.parse(execFileSync('git',['show',source+':shared/legal/release.json'],{encoding:'utf8'}));assert.equal(legal.activationAllowed,false);
const receipt={source,ref:'server/verse-b6-s2-r',candidate:'c0d3fcfe87218dab71cf06289ac8adc9772bcf5c',frontendTree:git('rev-parse',source+':rora-frontend'),nativeTree:git('rev-parse',source+':rora-frontend/android'),inputsVerified:inputs,path,sha256:hash(bytes),bytes:bytes.length,signer,profile:'ordinary release-channel / assembleDebug, existing signing retained',config,fixtureAbsent:true,bundledAssetsEqual:checked,activationAllowed:false};
assert.equal(receipt.frontendTree,git('rev-parse',receipt.candidate+':rora-frontend'));
writeFileSync(new URL('artifact.json',root),JSON.stringify(receipt,null,2)+'\n');process.stdout.write(JSON.stringify({source,sha256:receipt.sha256,bytes:bytes.length,signer,bundledAssetsEqual:checked,fixtureAbsent:true})+'\n');

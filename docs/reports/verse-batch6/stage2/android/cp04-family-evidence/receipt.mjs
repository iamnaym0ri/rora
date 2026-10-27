import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const source='174f0b6a3b2d4ec0e696ac98736472eac7d8b261',root='docs/reports/verse-batch6/stage2/android/cp04-family-evidence/';
const hash=b=>createHash('sha256').update(b).digest('hex');
const expected={
'docs/reports/verse-batch6/stage2/server/cp-r2-turn19.md':'8c464e3a18f2eb17b44ac1937c736090ecdd456c519eb7a69894aebaeb5fc4f5',
'docs/reports/verse-batch6/stage2/evidence/s2-r2-turn19-tests.txt':'39415382ef7b4113608b4c9a48ab2dfd832a024e915b7c6d34b1e61897e84cf2',
'backend-logic/verseArch/templateCompiler/diversityCatalog.cjs':'02c3f9ec61be3bcec497535549392672110a0632cd9b9a5b562df9bad58f51e8',
'shared/contracts/verseCommandPanel/v1/fixtures/cp04.manifest-capabilities.json':'0ba7d4e23531b08f25b81f574adc9909bab06386f7f33e17b36a87e600da5659',
'backend-logic/tests/verseB6S2Cp04Declarations.contract.mjs':'db6822be8359beffe7504cd1008f56d3769d90530077c663b25805d2c09b502c',
'docs/reports/verse-batch6/contracts.md':'317bdf9b5edf5da6a537781661496693f15712823f00fe03d90705cb7e6e47ce',
'docs/batch6/agent-context/server.md':'9fd53087b6a12c1e1d4a35378667d28f635da30ee34798ad5bb8b4a0700d5a1a'};
const inputs=Object.entries(expected).map(([path,want])=>({path,sha256:hash(execFileSync('git',['show',source+':'+path])),expected:want}));
if(inputs.some(x=>x.sha256!==x.expected))throw new Error('Input mismatch');
const browser=['browser','browser-states','browser-extra','browser-back','browser-save'].map(name=>{
 const raw=readFileSync(root+name+'.txt','utf8').replaceAll('\r\n','\n');const start=raw.indexOf('### Result\n');const section=raw.slice(start+'### Result\n'.length).split('### Ran Playwright code')[0].trim();
 const result=JSON.parse(section);writeFileSync(root+name+'.json',JSON.stringify(result,null,2)+'\n');return{name,errors:result.errors,captures:result.results?.filter(r=>r.name).length || 0,overflows:result.results?.filter(r=>r.overflow).length || 0,...(name==='browser-back'?{returnedMember:result.focused,retainedQuery:result.query}:{})};
});
const images=readdirSync(root).filter(name=>name.endsWith('.png')).map(name=>({name,sha256:hash(readFileSync(root+name))}));
const changed=execFileSync('git',['diff','--name-only','be8ec9bf','--','rora-frontend/src'],{encoding:'utf8'}).trim().split('\n');
const legal=JSON.parse(readFileSync('shared/legal/release.json'));const legalText=JSON.stringify(legal);
const bound=changed.filter(path=>legalText.includes(path));
const result={source,base:'be8ec9bf4de71ce2c5e3f7ef3ccbc9c416255dc1',inputs,browser,images,supersededImages:['reader-save-200.png','channel_hub-save-200.png','showcase_wall-save-200.png'],changedProductFiles:changed,legal:{activationAllowed:legal.activationAllowed,changedFilesWithExistingBindings:bound},untouched:{main:execFileSync('git',['diff','--name-only','be8ec9bf','--','rora-frontend/src/main'],{encoding:'utf8'}).trim(),backendAndContracts:execFileSync('git',['diff',source,'--name-only','--','backend-logic','shared/contracts'],{encoding:'utf8'}).trim()}};
if(result.legal.activationAllowed!==false||bound.length)throw new Error('Review changed legal bindings');
writeFileSync(root+'receipt.json',JSON.stringify(result,null,2)+'\n');process.stdout.write(JSON.stringify({inputs:inputs.length,browser,images:images.length,legal:result.legal,untouched:result.untouched})+'\n');

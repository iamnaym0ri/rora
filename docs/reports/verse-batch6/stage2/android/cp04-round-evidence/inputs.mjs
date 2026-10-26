import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root='docs/reports/verse-batch6/stage2/android/cp04-round-evidence/',source='7f8e1121d28490f77ad441bb15dcae9ee9153d5c';
const expected={
'docs/reports/verse-batch6/stage2/server/cp-r2-turn20.md':'3da7e6cc026e656369aa0e8ba5074388160945916240e208f89b505b1d8e4201',
'docs/reports/verse-batch6/stage2/evidence/s2-r2-turn20-tests.txt':'e53cb85b755a75899e08b3197a08fe5b28107276bb708dde11712e39d63456e3',
'docs/reports/verse-batch6/stage2/evidence/cp03-freeze-04/classification.json':'888f7d071ce8fd573cf6c9b6e352884875ddc91b89942b14b6e137b23e40b03a',
'backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json':'c9444c0b5cce8249f6cd3e24129d25fe756cff93879f56316c32250cacc797de',
'backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json':'8fe9bee57f4a4a79cefe82901ae3d2c61a965d5eb5884b65549c54107e715e80',
'docs/reports/verse-batch6/stage2/release-proposal-stage2.md':'c28c274e745a053f7b06997c986645f4a37791144ddfea864c35b03757bcd188',
'docs/batch6/agent-context/server.md':'11289f43a16b44332a782273ae151417cf7409c4da17377b6b7e579f62ba7d39'};
const inputs=Object.entries(expected).map(([path,expected])=>{const sha256=createHash('sha256').update(execFileSync('git',['show',source+':'+path])).digest('hex');assert.equal(sha256,expected);return{path,sha256};});
const raw=readFileSync(root+'browser.txt','utf8').replaceAll('\r\n','\n');
const browser=JSON.parse(raw.split('### Result\n')[1].split('### Ran Playwright code')[0].trim());
assert.deepEqual(browser.errors,[]);assert.equal(browser.results.length,6);assert.ok(browser.results.every(r=>!r.overflow));
writeFileSync(root+'browser.json',JSON.stringify(browser,null,2)+'\n');
const legal=JSON.parse(readFileSync('shared/legal/release.json'));
const changed=execFileSync('git',['diff','--name-only','aa9a7b8a','HEAD','--','rora-frontend/src'],{encoding:'utf8'}).trim().split('\n');
const bound=changed.filter(p=>JSON.stringify(legal).includes(p));assert.deepEqual(bound,[]);assert.equal(legal.activationAllowed,false);
const untouched=execFileSync('git',['diff',source,'--name-only','--','backend-logic','shared/contracts'],{encoding:'utf8'}).trim();assert.equal(untouched,'');
writeFileSync(root+'inputs.json',JSON.stringify({source,product:'f87998ecadbadc8f0b9d79522a56aaf095462e2f',inputs,browser:{captures:6,pageErrors:0,horizontalOverflows:0},legal:{activationAllowed:false,changedFilesWithExistingBindings:bound},backendAndContractsEqual:true},null,2)+'\n');
process.stdout.write('7 input hashes match;6 captures;0pageerrors/overflow;legal binding check clear;backend/contracts exact.\n');

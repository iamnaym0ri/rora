import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const ref='8952c651ebfa1cb74326304c8f929cf4f1ac2646';
const expected={
 'docs/reports/verse-batch6/stage2/server/cp-r2-turn22.md':'bee654578c9d599dde06a38261fc31d43a38609f5b0b0c3318be17003223c7f8',
 'docs/reports/verse-batch6/stage2/evidence/s2-r2-turn22-tests.txt':'76ff80aaf7f76839e2f0fed2b7d669d4629143d19d50f1de0eb22dde988bf8fd',
 'docs/reports/verse-batch6/stage2/evidence/cp03-freeze-04/SR-FREEZE04-MIX-01.md':'c1360cd548e2d4dc3a3b73c7e7e0bf9d2376b01baaf5f573f481bc4926ade71e',
 'backend-logic/tests/commandPanelFreeze/paths.mjs':'ce069369545e9059a51beef70c2dc680929c5da614285fd6abcf7456ebf3f226',
 'backend-logic/tests/commandPanelFreezeScanner.contract.mjs':'c516134d50a868d7c46962a41944f4584b49371831048dc3138914122105dfe2',
 'docs/reports/verse-batch6/contracts.md':'c3ef0bc653103cb82ae4fc998542961cb81973b2ca95baac1096a60b93004ccb',
 'shared/contracts/verseCommandPanel/v1/fixtures/roles.refused.revision-conflict.json':'b73c48a95b4918e8463ff54c809386fa75c7aff8f18f702af41ef02ec9abd748',
 'backend-logic/scripts/sql/B6S2_2026-10-26_verse_custom_role_identity.sql':'f0b74f2b882cdaa1be906809c990f0021630a457d856c9d1b9dc53f2d3c82fc1',
 'docs/batch6/agent-context/server.md':'4d1601c6bbd5e177ab85b3e601144c1a2c0f15a6df9d4de127a1ec6e206b69c8',
};
const results=Object.entries(expected).map(([path,expected])=>{const actual=createHash('sha256').update(execFileSync('git',['show',`${ref}:${path}`])).digest('hex');return {path,expected,actual,match:actual===expected};});
writeFileSync(new URL('inputs.json',import.meta.url),JSON.stringify({ref,results},null,2)+'\n');
if(results.some(r=>!r.match))throw Error('Input mismatch');
process.stdout.write(`${results.length}/${results.length} input hashes verified\n`);

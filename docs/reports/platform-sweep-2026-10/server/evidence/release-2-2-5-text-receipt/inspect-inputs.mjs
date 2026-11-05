import {execFileSync} from 'node:child_process';import {createHash} from 'node:crypto';import {writeFileSync} from 'node:fs';
const peer='99c751c4a103304497535f0375abab347ddc1188';const base='a6e9cceba7fad9784e489aa97193cf8bfaa54f28';
const entries={
 'text-post-receipt-contract-request.json':'7236713a14ceabc298b12c0f51e6c92aaf4ae83d074b08ef9b7bfdf0ff502b38',
 'release225-text-receipt-request.md':'689620d7b9b249e7f67d3080e1653c71663f700dc0facdd69c6f50a1dfbfac0b',
 'release225-npm-audit-triage.md':'4af50e07c3bd94ed82c33fa9e34e4d52f89b525c92ebfddaa0db418e9478f379',
 'context.md':'8c17a37a10137c3f971b6b009b8d7a756f6f920535b4f28bcea208d2a4eddd5f',
 'legal-binding-request.json':'3ac22542ad27a8fe6667a02f27f00acedbed77bff7bef2548dc4b13bb23717e5',
 'evidence/release225-text-receipt-request/checks.json':'bfda053fa697f9299954498a05c49266d480904906eefbd3cab1b14ed12de9a4'};
const artifacts=Object.entries(entries).map(([name,expected])=>{const path='docs/reports/platform-sweep-2026-10/android/'+name;const sha256=createHash('sha256').update(execFileSync('git',['show',peer+':'+path])).digest('hex');if(sha256!==expected)throw Error(name);return {path,sha256};});
writeFileSync(new URL('inputs.json',import.meta.url),JSON.stringify({base,peer,artifacts},null,2)+'\n');console.log(artifacts.length+' input hashes exact');

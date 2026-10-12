import{execFileSync}from'node:child_process';import{writeFileSync}from'node:fs';import{createHash}from'node:crypto';
const root=new URL('../../../',import.meta.url);const out=new URL('./',import.meta.url);const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:16*1024*1024});
const inputs=[
 ['b1809d66c974f3a9fd674761c193104e19fd106c','docs/reports/codex-c7-ios-coordinator-full-handoff-2026-10-11-evidence/030-r5-physical-evidence/video309-position-result.json','ios-video309-position-result.json'],
 ['b1809d66c974f3a9fd674761c193104e19fd106c','docs/reports/codex-c7-ios-coordinator-full-handoff-2026-10-11-evidence/030-r5-physical-evidence/video-fixture-correction.json','ios-video-fixture-correction.json'],
 ['b1809d66c974f3a9fd674761c193104e19fd106c','docs/reports/codex-c7-ios-coordinator-full-handoff-2026-10-11-evidence/031-portrait-launch-evidence/patch-provenance.json','ios-portrait-provenance.json'],
 ['b1809d66c974f3a9fd674761c193104e19fd106c','docs/reports/codex-c7-ios-coordinator-full-handoff-2026-10-11.md','ios-update033.md'],
 ['9533b653cc833037cf6eceaf15a34d2f1bd4d315','docs/mobile/product-readiness/c7-2026-10-08/ios-journey-repair-review.json','ios-reviewed-ae96171b.json'],
 ['9533b653cc833037cf6eceaf15a34d2f1bd4d315','docs/reports/codex-c7-ios-journey-proposal-review-2026-10-12.md','ios-update034.md'],
 ['42693645780f8697953f983e9c626ea934c3a4ca','docs/reports/codex-c7-server-repair-state-2026-10-12-evidence/identity-mapping.json','server-identity-mapping.json'],
 ['42693645780f8697953f983e9c626ea934c3a4ca','docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json','server-control-at-handoff.json'],
];
const receipts=inputs.map(([commit,path,destination])=>{const bytes=git('show',`${commit}:${path}`);writeFileSync(new URL(destination,out),bytes);return{commit,path,destination,sha256:createHash('sha256').update(bytes).digest('hex'),git_blob:git('rev-parse',`${commit}:${path}`).toString().trim()}});
writeFileSync(new URL('upstream-inputs.json',out),JSON.stringify(receipts,null,2)+'\n');

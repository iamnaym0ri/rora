import{execFileSync}from'node:child_process';import{readdirSync,readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import assert from'node:assert/strict';
const base='docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/',folders=[base+'install-r6/',base+'r6-journeys-20261012/'];
const git=(...args)=>execFileSync('git',args,{maxBuffer:32*1024*1024}),hash=b=>createHash('sha256').update(b).digest('hex');
const candidate=JSON.parse(git('show','origin/server/c7-main-media-closure:docs/mobile/product-readiness/c7-2026-10-08/server-candidate.json')),control=JSON.parse(git('show','origin/server/c7-main-media-closure:docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json'));
for(const k of ['R','C','root_tree','frontend_tree'])assert.equal(candidate[k],control[k]);assert.equal(candidate.candidate_revision,6);assert.equal(candidate.superseded,false);assert.equal(control.candidate_superseded,false);
for(const folder of folders){
 const names=readdirSync(folder).filter(n=>!['manifest.json','publication-manifest.json'].includes(n));
 for(const name of names){if(!name.endsWith('.png'))writeFileSync(folder+name,readFileSync(folder+name,'utf8').replace(/\r\n/g,'\n'));if(name.endsWith('.json'))JSON.parse(readFileSync(folder+name,'utf8').replace(/^\uFEFF/,''))}
 git('add','--',folder);
 const files=names.sort().map(name=>{const path=folder+name,b=git('show',':'+path);return{path,bytes:b.length,sha256:hash(b)}});
 const manifest=folder+(folder.includes('install-r6')?'manifest.json':'publication-manifest.json');writeFileSync(manifest,JSON.stringify({convention:'Git-staged bytes; text normalized LF; binary PNG unchanged; manifest excludes itself',R:candidate.R,files},null,2)+'\n');git('add','--',manifest);
 for(const f of files)assert.equal(hash(git('show',':'+f.path)),f.sha256);
}
const documents=['docs/mobile/product-readiness/c7-2026-10-08/android-install.json','docs/mobile/product-readiness/c7-2026-10-08/android-r6-journeys.json','docs/mobile/product-readiness/c7-2026-10-08/history/android-install-revision-5.json','docs/reports/codex-c7-android-install-r6-2026-10-12.md','docs/reports/codex-c7-android-r6-journeys-2026-10-12.md'];
git('add','--',...documents);
assert.equal(git('diff','--cached','--name-only','--','rora-frontend','backend-logic','shared').toString().trim(),'');
process.stdout.write(JSON.stringify({stagedEvidenceFolders:folders,documents,sourceUnchanged:true})+'\n');

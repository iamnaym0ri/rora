import{execFileSync}from'node:child_process';import{writeFileSync}from'node:fs';
const root=new URL('../../../',import.meta.url),out=new URL('./',import.meta.url);
const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:16*1024*1024});
const sha=args=>git(...args).toString().trim();
const source='83cbad5a703c9b3f9600df0d21e36af24e942f06',android='ae96171b9248c3e730eb6c267ce483c2c55ed524',ios='1d51afde6d55e21ca240e12a7ad254ca66c46d09',base='afe687f6a2f644bf8d8d277c134998f3ec97de11';
git('merge-base','--is-ancestor',android,source);git('merge-base','--is-ancestor',ios,source);
const same=(path,ref)=>({path,reference:ref,referenceBlob:sha(['rev-parse',`${ref}:${path}`]),finalBlob:sha(['rev-parse',`${source}:${path}`]),equal:git('show',`${ref}:${path}`).equals(git('show',`${source}:${path}`))});
const unchanged=[
 ...['src/main/messages/MessagesSection.jsx','src/platform/NativePlatformBridge.jsx','src/platform/fullscreenBack.js','src/platform/fullscreenBack.test.mjs','tests/visual/messages-profile-return-history.spec.ts'].map(p=>same('rora-frontend/'+p,android)),
 same('rora-frontend/ios/App/App/Info.plist',ios),
 ...['src/platform/nativeKeyboard.js','ios/App/App/AppDelegate.swift','ios/App/App/SceneDelegate.swift'].map(p=>same('rora-frontend/'+p,base)),
];
if(unchanged.some(r=>!r.equal))throw Error('Unexpected integration difference');
const changed=ref=>sha(['diff','--name-only',ref,source,'--','rora-frontend']).split('\n');
const result={recordedAtUtc:new Date().toISOString(),source,frontend:sha(['rev-parse',`${source}:rora-frontend`]),root:sha(['rev-parse',`${source}^{tree}`]),merge:sha(['rev-parse',`${source}^`]),android_ancestor:android,ios_ancestor:ios,both_ancestries_preserved:true,delta_from_accepted_C:changed(base),delta_from_android_proposal:changed(android),byte_equivalence:unchanged};
writeFileSync(new URL('source-verification.json',out),JSON.stringify(result,null,2)+'\n');
for(const[ref,name]of[[android,'incremental-runtime.patch'],[base,'complete-client-runtime.patch']]){
 const bytes=git('diff','--binary',ref,source,'--','rora-frontend');writeFileSync(new URL(name,out),bytes);
}
writeFileSync(new URL('source-identity.txt',out),`${source}\n${result.frontend}\n${result.root}\n`);

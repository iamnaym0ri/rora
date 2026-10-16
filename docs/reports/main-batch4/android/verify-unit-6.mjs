import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {assertLegalArtifactIntegrity} from '../../../../shared/legal/releaseGuard.mjs';
const here=path.dirname(fileURLToPath(import.meta.url)), root=path.resolve(here,'../../../..');
const git=(...args)=>execFileSync('git',args,{cwd:root});
const sha=b=>createHash('sha256').update(b).digest('hex');
const start='cd3975343f5f41ee815b2a5b4587a26109bb0706', implementation='565e3c44cea1d14c4fcf101c06cf5a4b9fef6258', input='0f5dcf68bdade33fd6af723b69c52f285e0a6342';
const suppliedArtifactsMatched={
  'ios/unit-5-attachments.md':'552151736cd7d6b3f1b342be5000027abf146911f5713496891f7085dbeac6de',
  'ios/unit-5-attachments/evidence.json':'57f2177717d373b1ac65264bd5b94f10451a35b0f224c60cd3179d77bbed10c0',
  'ios/unit-5-attachments/verification.json':'e14ae448a49d59820de095dca1df2224982bd36bc21c5d61a68e158ae44d0dda',
  'index.md':'2eb26e5a9ec7412aa9fda3a43efbb5032347d0e6344fa656603d92d9a35a5a6e',
};
for(const [file,hash] of Object.entries(suppliedArtifactsMatched)) assert.equal(sha(git('show',`${input}:docs/reports/main-batch4/${file}`)),hash,file);
assert.equal(git('diff','8de78a8b100e91055ed02401c9864bdb53af21c2',input,'--','rora-frontend','backend-logic','shared').length,0);
const changed=['rora-frontend/src/main/main.css','rora-frontend/src/main/messages/components/AttachmentPicker.jsx','rora-frontend/src/main/messages/lib/messageNormalize.js'];
assert.deepEqual(git('diff','--name-only',start,implementation,'--','rora-frontend/src').toString().trim().split('\n').sort(),changed.sort());
const sourceHashes=Object.fromEntries(changed.map(file=>[file,sha(fs.readFileSync(path.join(root,file)))]));
for(const [file,hash] of Object.entries(sourceHashes)) assert.equal(hash,sha(git('show',`${implementation}:${file}`)),file);
const preserved=['backend-logic','rora-frontend/ios','rora-frontend/android','shared','rora-frontend/src/platform','rora-frontend/src/main/messages/MessagesSection.jsx','rora-frontend/src/main/messages/lib/attachmentTypes.js'];
for(const file of preserved) assert.equal(git('diff',start,implementation,'--',file).length,0,file);
const legal=assertLegalArtifactIntegrity({verifySources:true});assert.equal(legal.activationAllowed,false);
const chromium={};
for(const file of ['unit-6-final.chromium.txt','unit-6-layout-themed.chromium.txt']) {
  const text=fs.readFileSync(path.join(here,file),'utf8');assert(!text.includes('### Error'),file);
  chromium[file]=JSON.parse(text.match(/### Result\s*\r?\n([^\r\n]+)/)[1]);
}
const webkit=JSON.parse(fs.readFileSync(path.join(here,'unit-6-functional.webkit.json')));
assert.equal(webkit.results.length,2);assert(webkit.results.every(row=>row.pass));
const codecs=JSON.parse(fs.readFileSync(path.join(here,'unit-6-codecs-unrouted.webkit.json'))).results[0].result;
assert(codecs.rows.some(row=>row.extension==='mp4'&&row.mode==='http'&&row.result==='loadeddata'));
assert(codecs.rows.some(row=>row.extension==='mp4'&&row.mode==='blob'&&row.error===4));
const screenshots=Object.fromEntries(['unit-6-chromium-large-text.png','unit-6-webkit-large-text.png','unit-6-chromium-video-playing.png'].map(file=>[file,sha(fs.readFileSync(path.join(here,file)))]));
const result={start,implementation,input,inputMessage:'f99fb2ab-0a6b-4736-b45f-cd59dfa2e437',suppliedArtifactsMatched,sourceHashes,preserved,
  frontendTree:git('rev-parse',`${implementation}:rora-frontend`).toString().trim(),backendTree:git('rev-parse',`${implementation}:backend-logic`).toString().trim(),
  inputRuntimeUnchanged:true,legalBindingsMatched:Object.keys(legal.sourceBindings).length,activationAllowed:false,bindingsChanged:[],
  lint:'2 changed JS/JSX files pass',focusedTests:'attachmentTypes9/9 and messagesSendReconcile7/7 pass',chromium,webkit,plainWebkitCodecDiagnostic:codecs,screenshots,
  evidenceLimits:['Chromium local MP4 decode/playback passed. Windows desktop WebKit rejects the same local blob in a plain video element, with and without interception; valid local-video playback remains unverified there and on both phones.','Current client limits unchanged: chat12582912 bytes/count3; ChannelHub10485760 bytes/count1. Requested50MB and aggregate/storage/native limits need server C-8.x.','No new native binary, phone access, real send, production API request, deployment or owner acceptance. Large-media memory, selected-byte restart recovery and downstream filenames not closed.'],
};
fs.writeFileSync(path.join(here,'unit-6-integrity.json'),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({artifactsMatched:4,sourceFiles:changed.length,bindings:result.legalBindingsMatched,chromiumPlayback:true,webkitPlayback:false,preservation:true})+'\n');

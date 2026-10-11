import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {safeWrite,R,C,frontendTree,assert} from '../r4-pass1-20261010/common.mjs';
const cwd='C:/rw/c7r4';
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),R);assert.equal(git('rev-parse','HEAD:rora-frontend'),frontendTree);
const paths=['src/platform/NativeFileInput.jsx','src/platform/devicePicker.js','src/platform/nativeFiles.js','src/main/messages/MessagesSection.jsx','src/main/messages/components/AttachmentPicker.jsx','src/main/messages/lib/messageNormalize.js'];
const files=paths.map(path=>({path:'rora-frontend/'+path,sha256:createHash('sha256').update(readFileSync(cwd+'/rora-frontend/'+path)).digest('hex')}));
const out={atUtc:new Date().toISOString(),R,C,frontendTree,files,
  changedSinceR2:git('diff','--name-only','caf423b2f4fd4d6ab202467500c793b26f311a9c',R,'--',...files.map(x=>x.path)),
  changedInProposal:git('diff','--name-only',R,'233e00c47cd90f2b9936176c47b56907a5d6ef57','--',...files.map(x=>x.path)),
  findings:['NativeFileInput.deliver invokes the existing onChange without dispatching a send','MessagesSection.onPickComposerFiles validates and creates local files/object URLs and saved draft metadata','Only explicit Send invokes the submission path','capturePhoto uses local native camera URI, saveToGallery:false, and app-owned temporary capture cleanup','Export uses Share.share; sheet closure does not certify a destination copy']};
assert.equal(out.changedSinceR2,'');assert.equal(out.changedInProposal,'');
out.serverHead=git('rev-parse','origin/server/c7-main-media-closure');out.iosHead=git('rev-parse','origin/ios/phase-8b-device-testing');
const raw=git('show','origin/server/c7-main-media-closure:docs/mobile/product-readiness/c7-2026-10-08/server-candidate-control.json');
const control=JSON.parse(raw);out.control={status:control.status,revision:control.current_candidate_revision,R:control.R,C:control.C,frontendTree:control.frontend_tree,superseded:control.candidate_superseded};
assert.equal(control.R,R);assert.equal(control.candidate_superseded,false);
safeWrite('../r4-core-finish-20261011/source-scope.json',out);process.stdout.write(JSON.stringify(out,null,2)+'\n');

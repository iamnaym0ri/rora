import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8').replace(/^\uFEFF/,''));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const before=read('preservation-before.json'),after=read('preservation-final.json');
assert.deepEqual(after.accounts,[30]);assert.equal(after.drafts,5);assert.equal(after.actions,0);assert.equal(after.mutations,0);
assert.equal(after.journalHash,after.workingHash);assert.equal(after.dmEnvelope.textEmpty,true);assert.equal(after.dmEnvelope.files,0);
assert.deepEqual(after.rows.map(r=>r.key).sort(),before.rows.map(r=>r.key).sort());
const changedRows=before.rows.filter(b=>after.rows.find(a=>a.key===b.key).valueHash!==b.valueHash).map(r=>r.key);
assert.deepEqual(changedRows,['draft:message:main:2']);
for(const cookie of before.cookies.filter(c=>c.domain==='api.rorasocial.com'))assert.equal(after.cookies.find(c=>c.name===cookie.name&&c.domain===cookie.domain)?.valueHash,cookie.valueHash);
for(const row of before.storage.filter(r=>r.key.startsWith('rora.push')))assert.equal(after.storage.find(r=>r.key===row.key)?.hash,row.hash);
assert.equal(read('installed-before.json').sha256,read('installed-after.json').sha256);
const end=read('phone-end.json');assert.equal(end.lock,null);assert.equal(end.forwards,null);assert.equal(end.screen.keyboardShown,false);
for(const row of read('generated-file-cleanup.json').results)assert.equal(row.absent,true);
const timings=[];
for(const surface of ['dm-image','dm-video','post']){
 const pick=read(surface+'-pick.json'),send=read(surface+'-send.json');
 const picked=Date.parse(pick.native.at),loaded=pick.samples.find(s=>s.preview.some(p=>p.loaded));
 assert.ok(loaded);assert.equal(pick.requests.some(r=>['POST','PUT','PATCH'].includes(r.method)),false);
 const acknowledgements=send.requests.filter(r=>/send-staged|posts\/create/.test(r.path));assert.equal(acknowledgements.length,1);const ack=acknowledgements[0];assert.ok([200,201].includes(ack.httpStatus));
 timings.push({surface,file:pick.target,pickReceipt:pick.native.at,previewReceiptMs:loaded.at-picked,composeDwellMs:send.intentAt-picked,sendDispatchToAckMs:ack.completedAt-send.intentAt,pickReceiptToAckMs:ack.completedAt-picked,recipientVisibleMs:null,recipientReason:'No recipient device/session observed; sender preview and ACK are not recipient delivery',ack:ack.response});
}
assert.equal(read('dm-pdf-pick.json').requests.length,0);assert.match(read('dm-pdf-pick.json').native.topActivity,/documentsui/);
for(const [name,path,id] of [['dm-image-unsend-confirm','/rora/main/messages/340',340],['dm-video-unsend-confirm','/rora/main/messages/341',341],['post-remove','/verses/aesthetic/posts/3489',3489]]){
 const r=read(name+'.json').requests.filter(r=>r.method==='DELETE'&&r.path===path);assert.equal(r.length,1);assert.equal(r[0].httpStatus,200);assert.equal(r[0].response.messageId||r[0].response.postId,id);
}
const capability=read('encoded-transforms.json').value;assert.equal(capability.livekit2172SupportPredicate,true);
const phoneLog=readFileSync(new URL('phone-actions.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line));
const serverAdmissionTimes={};
for(const [id,name] of [[340,'dm-image'],[341,'dm-video']]){
 const entry=phoneLog.find(e=>e.result?.value?.rows?.some(r=>r.id===id&&r.moderation?.admission?.state==='released'));
 assert.ok(entry);const row=entry.result.value.rows.find(r=>r.id===id);
 const created=read(name+'-send.json').requests.find(r=>r.path.endsWith('/send-staged')).response.payload.createdAt;
 serverAdmissionTimes[id]={created,release:row.moderation.admission.since,deltaMs:Date.parse(row.moderation.admission.since)-Date.parse(created),observedAt:entry.result.at};
}
for(const key of ['RTCRtpScriptTransform','senderCreateEncodedStreams','receiverCreateEncodedStreams'])assert.equal(capability[key],'function');
const requestPath=new URL('../../legal-binding-request.json',import.meta.url);
const req=JSON.parse(readFileSync(requestPath));
for(const [file,{required}] of Object.entries(req.files))assert.equal(hash(readFileSync(new URL('../../../../../../'+file,import.meta.url))),required);
const legal=JSON.parse(readFileSync(new URL('../../../../../../shared/legal/release.json',import.meta.url)));assert.equal(legal.activationAllowed,false);
for(const project of ['rora-frontend','rora-landing','rora-waitlist']){
 const v=JSON.parse(readFileSync(new URL('../../../../../../'+project+'/vercel.json',import.meta.url)));assert.equal(v.git.deploymentEnabled,false);
}
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const paths=['rora-frontend/src/main/messages/MessagesSection.jsx','rora-frontend/src/main/messages/lib/mainAttachmentActions.js','rora-frontend/src/main/messages/lib/attachmentTypes.js','rora-frontend/src/verses/aestheticPhone/AestheticPhoneComposer.jsx','rora-frontend/src/main/components/ShareSheetModal.jsx','backend-logic/roraArch/services/messagingService.js','rora-frontend/package-lock.json'];
const source=Object.fromEntries(paths.map(p=>[p,hash(readFileSync(new URL('../../../../../../'+p,import.meta.url)))]));
const files=Object.fromEntries(readdirSync(new URL('.',import.meta.url)).filter(n=>/\.(json|jsonl|mjs|png)$/.test(n)&&n!=='verification.json').sort().map(n=>[n,hash(readFileSync(new URL(n,import.meta.url)))]));
const result={at:new Date().toISOString(),evidence:'artifact assertions + source identity; physical observations stay separately labelled',base:'be9a22ce02278fe30d3699209e8de74c2256f879',headWhenChecked:git('rev-parse','HEAD'),status:'pass',timings,serverAdmissionTimes,preservation:{originalRowsUnchanged:4,changedRows,emptyEnvelope:true,sessionCsrfPushUnchanged:true,drafts:5,actions:0,mutations:0,newPexelsCookies:after.cookies.filter(c=>!before.cookies.some(b=>b.name===c.name&&b.domain===c.domain)).map(c=>c.name)},capability,bindings:{count:Object.keys(req.files).length,hashesUnchanged:true,final:true},source,files};
writeFileSync(new URL('verification.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify({...result,source:undefined,files:undefined,capability:undefined})+'\n');

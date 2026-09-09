// Restricted operator assessment and encrypted delivery artifact. This module
// does not send mail, infer identity verification, or export raw candidates.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, lstat, realpath, open, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const sha=value=>createHash('sha256').update(value).digest('hex');
const ref=value=>typeof value==='string'&&value.trim().length>0&&value.length<=300&&!/[\r\n]/.test(value);
export function assessmentTemplate({taskId,userId,candidates}) {
 return {taskId,userId,state:'unreviewed',identityReviewReference:'',thirdPartyReviewReference:'',assessmentReference:'',responseText:'',
  records:candidates.map(c=>({kind:c.kind,key:c.key,hash:c.hash,decision:'pending',basisReference:'',disclosureText:''}))};
}
export function preparePrivacyResponse({taskId,userId,candidates},assessment,{now=new Date(),expiresAt}={}) {
 if(assessment.taskId!==taskId||String(assessment.userId)!==String(userId)||assessment.state!=='reviewed')throw new Error('reviewed_assessment_required');
 if(!['identityReviewReference','thirdPartyReviewReference','assessmentReference'].every(key=>ref(assessment[key])))throw new Error('identity_and_third_party_review_required');
 if(typeof assessment.responseText!=='string'||!assessment.responseText.trim())throw new Error('response_explanation_required');
 const expiry=new Date(expiresAt);
 if(!Number.isFinite(+expiry)||+expiry<=+now||+expiry>+now+7*86400000)throw new Error('set_delivery_copy_expiry_within_seven_days');
 const keyed=new Map(candidates.map(c=>[`${c.kind}:${c.key}`,c]));
 if(!Array.isArray(assessment.records)||assessment.records.length!==keyed.size)throw new Error('assess_every_candidate');
 const seen=new Set(),disclosures=[];
 for(const item of assessment.records){
  const key=`${item.kind}:${item.key}`,original=keyed.get(key);
  if(!original||seen.has(key)||item.hash!==original.hash)throw new Error('candidate_changed_or_scope_mismatch');seen.add(key);
  if(!['disclose','redact','withhold'].includes(item.decision)||!ref(item.basisReference))throw new Error('record_assessment_required');
  if(item.decision!=='withhold'){
   if(typeof item.disclosureText!=='string'||!item.disclosureText.trim())throw new Error('reviewed_disclosure_text_required');
   // Only deliberately reviewed text crosses the delivery boundary. Raw row
   // objects, audit payloads and staff/reporter identifiers are never copied.
   disclosures.push({category:item.kind,information:item.disclosureText});
  }
 }
 return {schema:1,taskId,createdAt:now.toISOString(),deliveryCopyExpiresAt:expiry.toISOString(),
  explanation:assessment.responseText,information:disclosures,
  reviewReference:assessment.assessmentReference};
}
export async function privateCaseDirectory(directory){
 if(!path.isAbsolute(directory))throw new Error('absolute_private_directory_required');
 const repo=fileURLToPath(new URL('../../',import.meta.url));
 const resolved=path.resolve(directory);
 if(resolved===path.resolve(repo)||resolved.startsWith(path.resolve(repo)+path.sep))throw new Error('keep_private_cases_outside_repository');
 await mkdir(resolved,{recursive:true,mode:0o700});
 if(await realpath(resolved)!==resolved)throw new Error("private_directory_must_not_use_symlinks");
 const stat=await lstat(resolved);if(stat.isSymbolicLink()||!stat.isDirectory()||(stat.mode&0o077)!==0)throw new Error('private_directory_permissions_required');
 return resolved;
}
async function writeExclusive(file,bytes){const h=await open(file,'wx',0o600);try{await h.writeFile(bytes);await h.sync();}finally{await h.close();}}
export async function writeRestrictedCandidates(directory,bundle){
 const dir=await privateCaseDirectory(directory);
 await writeExclusive(path.join(dir,'candidates.json'),JSON.stringify({...bundle,state:'restricted_unreviewed'},null,2)+'\n');
 await writeExclusive(path.join(dir,'assessment.json'),JSON.stringify(assessmentTemplate(bundle),null,2)+'\n');
 return {candidateCount:bundle.candidates.length,state:'restricted_unreviewed'};
}
export async function encryptPrivacyResponse(directory,response){
 const dir=await privateCaseDirectory(directory),key=randomBytes(32),iv=randomBytes(12);
 const plaintext=JSON.stringify(response),cipher=createCipheriv('aes-256-gcm',key,iv);
 const ciphertext=Buffer.concat([cipher.update(plaintext,'utf8'),cipher.final()]);
 const artifact={algorithm:'AES-256-GCM',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')};
 // The key is a SEPARATE artifact. Deliver only after identity assessment,
 // through a different agreed channel. It is never returned in logs or URLs.
 await writeExclusive(path.join(dir,'response.encrypted.json'),JSON.stringify(artifact)+'\n');
 await writeExclusive(path.join(dir,'response.key'),key.toString('base64')+'\n');
 await writeExclusive(path.join(dir,'delivery.json'),JSON.stringify({state:'prepared_not_sent',taskId:response.taskId,
  sha256:sha(JSON.stringify(artifact)+'\n'),expiresAt:response.deliveryCopyExpiresAt,assessmentReference:response.reviewReference},null,2)+'\n');
 key.fill(0);
 return {state:'prepared_not_sent',sha256:sha(JSON.stringify(artifact)+'\n'),expiresAt:response.deliveryCopyExpiresAt};
}
export function decryptPrivacyResponse(artifact,key){
 const decipher=createDecipheriv('aes-256-gcm',Buffer.from(key.trim(),'base64'),Buffer.from(artifact.iv,'base64'));
 decipher.setAuthTag(Buffer.from(artifact.tag,'base64'));
 return JSON.parse(Buffer.concat([decipher.update(Buffer.from(artifact.ciphertext,'base64')),decipher.final()]).toString('utf8'));
}
export async function expirePrivacyDeliveryCopy(directory,{now=new Date()}={}){
 const dir=await privateCaseDirectory(directory),metadata=JSON.parse(await readFile(path.join(dir,'delivery.json'),'utf8'));
 if(!Number.isFinite(Date.parse(metadata.expiresAt)))throw new Error('delivery_expiry_missing');
 if(Date.parse(metadata.expiresAt)>+now)return {expired:false};
 // Candidate/evidence retention is a separate assessed case purpose. Expire
 // only the prepared delivery copy and its key; do not erase held evidence.
 for(const name of ['response.encrypted.json','response.key'])await unlink(path.join(dir,name)).catch(e=>{if(e.code!=='ENOENT')throw e;});
 return {expired:true};
}

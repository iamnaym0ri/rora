import {pathToFileURL} from 'node:url';
import {resolve as resolvePath} from 'node:path';
const root=pathToFileURL(resolvePath(process.argv[2])+'/');
import assert from 'node:assert/strict';
const {sourceFunction}=await import(new URL('tests/contracts/cpSourceHarness.mjs',root));
let resolve, request=0;const state={},intents=[];const capture=k=>v=>{state[k]=v};
const submit=sourceFunction('verses/aestheticPhone/AestheticPhoneComposer.jsx','submit',{
 canPost:true,nativeSessionBoundary:{capture:()=>1,current:()=>true},scopeRef:{current:'fixture'},draftScope:'fixture',
 setUploading:capture('uploading'),setUploadError:capture('error'),setRefusedFingerprint:capture('refused'),
 media:[],verseId:998,verseType:'aesthetics',caption:'[sweep-test] delayed fixture',runtime:{userId:999,subaccountId:996},userSubAccount:{id:996},
 authoredPosts:{remember:(scope,post)=>{state.authored=post}},primaryAesthetic:null,vibeTags:[],derivedHashtags:[],visibility:'only_me',contentWarning:'',mode:'create',postId:null,
 UPDATE_ENDPOINT:'/verses/aesthetic/posts/update',CREATE_ENDPOINT:'/verses/aesthetic/posts/create',
 postStages:{post:()=>{request++;return new Promise(r=>{resolve=r})}},discardSavedDraft:()=>{state.discarded=true},emitIntent:x=>intents.push(x),unusableFileError:e=>{throw e}
});
const pending=submit();await new Promise(r=>setImmediate(r));
const before={request,uploading:state.uploading,authorRow:!!state.authored,navigationIntents:intents.length};
assert.deepEqual(before,{request:1,uploading:true,authorRow:false,navigationIntents:0});
resolve({data:{postId:997}});await pending;
assert.equal(state.authored.id,997);assert.equal(intents[0].type,'POST_CREATED');
console.log(JSON.stringify({method:'I/fixture real Aesthetic submit callback, deferred promise only; no HTTP/device mutation',pending:before,afterAcknowledgement:{uploading:state.uploading,authorRow:state.authored.id,navigationIntents:intents.length}},null,2));

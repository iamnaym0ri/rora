import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './contracts/cpSourceHarness.mjs';
import { readPublicImagePolicy, requestImageSave } from '../src/components/media/contentPolicy.js';
import { externalHttp } from '../src/platform/urlPolicy.js';

const publicData = (allowImageSave = true) => ({ capabilities: { allowImageSave, canManageContentPolicy: false } });
const transferUrl = sourceFunction('platform/attachmentTransfer.js', 'protectedAttachmentUrl');
for (const path of ['/verses/81/showcase/works/41/image', '/verses/showcase/public/shape-gallery/works/41/image']) {
  test(`export accepts existing streamed work route ${path}`, () => assert.equal(transferUrl(path, 'https://api.fixture.test'), `https://api.fixture.test${path}`));
}
test('work export rejects foreign origins, traversal, tokens, other actions and malformed typed IDs', () => {
  for (const path of ['https://foreign.test/verses/81/showcase/works/41/image', '/verses/81/showcase/works/41', '/verses/81/showcase/works/41/image?token=x', '/verses/81/showcase/works/41/image#x', '/verses/0/showcase/works/41/image', '/verses/81/showcase/works/x/image', '/verses/showcase/public/%2fsecret/works/41/image', '/verses/showcase/public/../works/41/image']) assert.equal(transferUrl(path,'https://api.fixture.test'),null,path);
});
test('existing resource byte route remains valid', () => assert.equal(transferUrl('/verses/81/resources/shape/content','https://api.fixture.test'),'https://api.fixture.test/verses/81/resources/shape/content'));

for (const path of ['blocks/features/reader/useReaderRuntime.js', 'blocks/features/verseReaderBlock.jsx', 'blocks/features/showcase/ShowcaseHost.jsx']) {
  for (const type of ['image','file','text']) test(`${path} opens ${type} through its existing authority surface`, async () => {
    const seen={access:0,window:0,viewer:[],note:0};
    const open=sourceFunction(path,'openResource',{
      resourceType:r=>r.resource_type, openResourceImage:r=>seen.viewer.push(r),
      resourceClient:{getResourceAccess:async()=>{seen.access++;return{access:{url:'https://api.fixture.test/image'}};}},verseId:81,
      window:{open:()=>seen.window++},document:{activeElement:null},noteReturnFocusRef:{current:null},showToast:()=>{},setTextNote:()=>seen.note++,
    });
    const resource={id:'shape',resource_type:type};await open(resource);
    assert.equal(seen.viewer.length,type==='image'?1:0);assert.equal(seen.access,type==='file'?1:0);assert.equal(seen.window,type==='file'?1:0);assert.equal(seen.note,type==='text'?1:0);
  });
}

test('public policy uses strict projected capability and never synthesizes a revision or owner authority', () => {
  assert.deepEqual(readPublicImagePolicy(publicData(false)),{allowImageSave:false});
  for(const data of [null,{}, {capabilities:{allowImageSave:true}},publicData(null),publicData('true'),{capabilities:{allowImageSave:true,canManageContentPolicy:true}}]) assert.throws(()=>readPublicImagePolicy(data));
});
for(const [label,data,reason,expected] of [['enabled',publicData(),undefined,1],['restricted',publicData(false),'restricted',0],['missing',{},'unavailable',0]]) test(`public wall ${label} cannot fall through Main's null coordinate`,async()=>{
  let reads=0,exports=0;
  const result=await requestImageSave({verseId:null,publicShowcaseSlug:'shape-gallery',current:()=>true,read:async()=>{reads++;return data;},transfer:async()=>{exports++;return{ok:true};}});
  assert.equal(reads,1);assert.equal(exports,expected);assert.equal(result.reason,reason);
});
test('public policy revoked or failed during fresh export never saves or retries',async()=>{
  let exports=0,reads=0;
  const result=await requestImageSave({verseId:null,publicShowcaseSlug:'shape-gallery',current:()=>true,read:async()=>{reads++;throw {response:{status:403}};},transfer:()=>exports++});
  assert.equal(result.reason,'unavailable');assert.equal(exports,0);assert.equal(reads,1);
});
test('late public policy after viewer/account exit cannot export',async()=>{
  let current=true,resolve,exports=0;
  const pending=requestImageSave({verseId:null,publicShowcaseSlug:'shape-gallery',current:()=>current,read:()=>new Promise(r=>resolve=r),transfer:()=>exports++});
  current=false;resolve(publicData());assert.equal((await pending).reason,'cancelled');assert.equal(exports,0);
});
test('malformed public coordinate cannot become Main allowance',async()=>{
  for(const slug of ['',{},true]) assert.equal((await requestImageSave({verseId:null,publicShowcaseSlug:slug,current:()=>true,read:async()=>publicData(),transfer:()=>assert.fail('export')})).reason,'unavailable');
});
test('resource viewer accepts only fresh HTTP image access responses',()=>{
  const read=sourceFunction('components/media/ResourceImageViewer.jsx','readResourceImage',{externalHttp});
  assert.deepEqual(read({access:{url:'https://api.fixture.test/verses/81/resources/shape/content',mimeType:'image/png'}}),{url:'https://api.fixture.test/verses/81/resources/shape/content',type:'image/png'});
  for(const access of [{url:'javascript:alert(1)',mimeType:'image/png'},{url:'https://u:p@fixture.test/a',mimeType:'image/png'},{url:'https://fixture.test/a',mimeType:'text/html'},{url:'https://fixture.test/a'},{}]) assert.throws(()=>read({access}));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { contentPolicyId, readContentPolicy, requestImageSave, isImageAttachment, IMAGE_SAVE_RESTRICTED } from '../src/components/media/contentPolicy.js';
import { sourceFunction } from './contracts/cpSourceHarness.mjs';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
const policy = (allowImageSave = true, revision = 0) => ({ verseId: 81, allowImageSave, revision, capabilities: { canManageContentPolicy: true } });
test('policy IDs distinguish Main, unresolved Verse and canonical positive integer', () => {
  for (const id of [null, undefined, 0, -1, 1.5, '01', '1e2', '', NaN, Number.MAX_SAFE_INTEGER + 1]) assert.equal(contentPolicyId(id), null);
  assert.equal(contentPolicyId('81'), 81);
});
test('policy rejects malformed, wrong target and implicit default permissions', () => {
  assert.deepEqual(readContentPolicy(policy(false), 81), policy(false));
  for (const value of [null, {}, {...policy(),verseId:82}, {...policy(),allowImageSave:1}, {...policy(),revision:null}, {...policy(),revision:-1}, {...policy(),revision:1.2}, {...policy(),capabilities:{}}, {...policy(),capabilities:{canManageContentPolicy:'true'}}]) assert.throws(() => readContentPolicy(value,81));
});
test('image classification includes protected opaque locators and filename evidence', () => {
  for (const value of [{type:'image'}, {type:'image/png'}, {type:'gif'}, {mediaClass:'image'}, {name:'Picture.PNG'}, {url:'https://fixture.test/p.webp?q=1'}]) assert.equal(isImageAttachment(value),true);
  assert.equal(isImageAttachment({type:'application/pdf',name:'file.pdf'}),false);
});
for (const [label, id, data, transfers, reason] of [
  ['Main has no Verse lookup',null,null,1,undefined], ['unknown Verse',0,policy(),0,'unavailable'],
  ['enabled',81,policy(),1,undefined], ['restricted',81,policy(false),0,'restricted'],
  ['malformed',81,{},0,'unavailable'], ['wrong Verse',82,policy(),0,'unavailable'],
]) test(`export ${label}`,async()=>{
  let reads=0, sent=0;
  const result=await requestImageSave({verseId:id,current:()=>true,read:async()=>{reads++;return data;},transfer:async()=>{sent++;return{ok:true};}});
  assert.equal(sent,transfers); assert.equal(result.reason,reason); if(id===null) assert.equal(reads,0);
});
test('export never begins after a late policy read leaves account/viewer',async()=>{
  let current=true,resolve,sent=0;
  const pending=requestImageSave({verseId:81,current:()=>current,read:()=>new Promise(r=>resolve=r),transfer:()=>sent++});
  current=false;resolve(policy());assert.equal((await pending).reason,'cancelled');assert.equal(sent,0);
});
test('export dependency failure never downloads or retries',async()=>{
  let reads=0,sent=0;
  const result=await requestImageSave({verseId:81,current:()=>true,read:async()=>{reads++;throw Error('unavailable');},transfer:()=>sent++});
  assert.equal(result.reason,'unavailable');assert.equal(reads,1);assert.equal(sent,0);
});
function menu(options={}) {
  const state={sent:0, notices:[], callbacks:0, closes:0, reads:0}; let resolve;
  const lifetime={current:1}, flight={current:false};
  const config={verseId:81,path:'/verses/81/content-policy',allowed:true,load:async()=>{}};
  const handle=sourceFunction('components/threadActions/ThreadMessageActions.jsx','handleSave',{
    saveFlight:flight,saveLifetime:lifetime,policy:config,nativeSessionBoundary:{capture:()=>1,current:()=>!options.departed},
    isImageAttachment,requestImageSave,IMAGE_SAVE_RESTRICTED,
    axios:{get:async()=>{state.reads++;if(options.hold)return new Promise(r=>resolve=r);if(options.error)throw Error('unavailable');return {data:policy(options.allowed!==false)};}},
    saveAttachmentToDevice:async()=>{state.sent++;return {ok:true};},returnFocusToTrigger:()=>{},
    setSavingUrl:()=>{},setSaveNotice:x=>state.notices.push(x),onSave:()=>state.callbacks++,setOpen:()=>state.closes++,
  });
  return{state,handle,lifetime,config,resolve:()=>resolve?.({data:policy()})};
}
test('menu checks current Verse restriction before saving',async()=>{const h=menu({allowed:false});await h.handle({type:'image/png',url:'https://fixture.test/private'});assert.equal(h.state.sent,0);assert.ok(h.state.notices.includes(IMAGE_SAVE_RESTRICTED));});
test('menu unavailable policy cannot become a download',async()=>{const h=menu({error:true});await h.handle({type:'image/png'});assert.equal(h.state.sent,0);assert.equal(h.state.reads,1);});
test('menu duplicate activation shares one flight',async()=>{const h=menu({hold:true});const p=h.handle({type:'image/png'});await h.handle({type:'image/png'});h.resolve();await p;assert.equal(h.state.sent,1);assert.equal(h.state.reads,1);});
test('menu late read after unmount never saves or calls parent',async()=>{const h=menu({hold:true});const p=h.handle({type:'image/png'});h.lifetime.current++;h.resolve();await p;assert.equal(h.state.sent,0);assert.equal(h.state.callbacks,0);});
test('menu account departure never starts transfer',async()=>{const h=menu({departed:true});await h.handle({type:'image/png'});assert.equal(h.state.sent,0);});
test('menu Main image positive control',async()=>{const h=menu();h.config.verseId=null;await h.handle({type:'image/png'});assert.equal(h.state.sent,1);assert.equal(h.state.reads,0);});
test('menu non-image file positive control',async()=>{const h=menu({allowed:false});await h.handle({type:'application/pdf'});assert.equal(h.state.sent,1);assert.equal(h.state.reads,0);});
function owner(options={}) {
  const state={patches:[],pending:options.pending||null,notices:[],denials:0,reads:0,confirmed:0};
  const read={state:'ready',path:'/verses/81/content-policy',data:policy(),deny:()=>{state.denials++;read.state='denied';},load:async()=>{state.reads++;return options.readFail?null:policy(false,1);}};
  const operation={current:()=>state.pending,begin:async value=>{state.pending={...value,operationId:'fixture-id'};return !options.persistenceFail;},settle:async()=>{state.pending=null;return true;}};
  const bindings={flight:{current:false},operation,read,verseId:81,current:()=>!options.departed,
    setBusy:()=>{},setNotice:x=>state.notices.push(x),readContentPolicy,confirmRora:()=>state.confirmed++,
    axios:{patch:async(path,body)=>{state.patches.push({path,body}); if(options.error)throw options.error;return{data:options.response||policy(false,1)};}},
  };
  return{state,change:sourceFunction('commands/pages/CommandContentPolicy.jsx','change',bindings),check:sourceFunction('commands/pages/CommandContentPolicy.jsx','check',bindings),read};
}
test('owner sends exact revision/value once after journal persistence',async()=>{const h=owner();await h.change(false);assert.deepEqual(h.state.patches,[{path:'/verses/81/content-policy',body:{allowImageSave:false,expectedRevision:0}}]);assert.equal(h.state.pending,null);assert.equal(h.state.confirmed,1);assert.equal(h.state.denials,1);});
test('owner missing persistence prevents PATCH',async()=>{const h=owner({persistenceFail:true});await h.change(false);assert.equal(h.state.patches.length,0);});
test('owner lost PATCH stays pending; check GET releases choice without replay',async()=>{const h=owner({error:Error('timeout')});await h.change(false);assert.ok(h.state.pending);await h.change(false);assert.equal(h.state.patches.length,1);await h.check();assert.equal(h.state.pending,null);assert.equal(h.state.patches.length,1);});
test('owner failed status read keeps uncertain request',async()=>{const h=owner({pending:{operationId:'old'},readFail:true});await h.check();assert.ok(h.state.pending);assert.equal(h.state.patches.length,0);});
for(const status of [400,401,403,404,409,429]) test(`owner definite refusal ${status} requires new read`,async()=>{const h=owner({error:{response:{status}}});await h.change(false);assert.equal(h.state.pending,null);assert.equal(h.read.state,'denied');assert.equal(h.state.patches.length,1);});
test('owner malformed acknowledgement is unknown and retained',async()=>{const h=owner({response:policy(true,1)});await h.change(false);assert.ok(h.state.pending);assert.equal(h.state.confirmed,0);});
test('owner capability false never writes',async()=>{const h=owner();h.read.data.capabilities.canManageContentPolicy=false;await h.change(false);assert.equal(h.state.patches.length,0);});
test('owner account departure never writes',async()=>{const h=owner({departed:true});await h.change(false);assert.equal(h.state.patches.length,0);});
test('Look Into exports canonical Hub coordinates, never a blob preview or swapped hostname',()=>{
  const build=sourceFunction('main/messages/components/LookIntoNativeConversation.jsx','channelAttachmentSaveUrl',{apiOrigin:()=> 'https://api.fixture.invalid'});
  assert.equal(build(81,'message/a',{attachmentId:'attachment?b'}),'https://api.fixture.invalid/verses/81/channel-hub/messages/message%2Fa/attachments/attachment%3Fb/content');
  for(const args of [[0,'m',{id:'a'}],[81,'',{id:'a'}],[81,'m',{}],[-1,'m',{id:'a'}]])assert.equal(build(...args),'');
});
test('actual Command Panel sections add Content only for owner operator without replacing recipe sections',()=>{
  const source=readFileSync(new URL('../src/blocks/features/commandPanelBlock.jsx',import.meta.url),'utf8');
  const tree=ts.createSourceFile('panel.jsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);let expression;
  const visit=node=>{if(ts.isVariableDeclaration(node)&&node.name.getText(tree)==='visibleSections') expression=node.initializer.arguments[0].getText(tree);ts.forEachChild(node,visit);};visit(tree);
  assert.ok(expression);
  for(const [role,tier,expected]of[['owner','operator',true],['moderator','operator',false],['member','member',false],['owner','visitor',false]]){
    const bindings={actor:{role},panelTier:tier,PANEL_TIER:{OPERATOR:'operator',MEMBER:'member'},verseManifest:{},allCommands:[],declaredSections:[],nativeDesignAllowed:false,
      VERSE_CAPABILITY:{},can:()=>false,resolveCommandPanelSections:()=>[{key:'recipe',label:'Recipe',groups:['recipe']}],resolveAudienceCommandPanelSections:()=>[{key:'overview'}],informationSections:base=>base};
    const run=new Function(...Object.keys(bindings),`return (${expression})();`);const sections=run(...Object.values(bindings));
    assert.equal(sections.some(s=>s.key==='content'),expected);assert.equal(sections[0].key,tier==='operator'?'recipe':'overview');
  }
});

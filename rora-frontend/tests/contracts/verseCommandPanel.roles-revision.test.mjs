import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sourceFunction,operationHarness,stateStore,errorFrom} from './cpSourceHarness.mjs';
import {roleWireList,roleSaveRefusal} from '../../src/commands/memberGovernance.js';
import {commandOutcome} from '../../src/commands/commandOutcome.js';

const sample=name=>JSON.parse(readFileSync(new URL(`../../../shared/contracts/verseCommandPanel/v1/fixtures/${name}.json`,import.meta.url)));
const conflict=sample('roles.refused.revision-conflict'),removed=sample('roles.removed.confirmed');
function harness({revision='1111111111111111',response=removed,error=null,reload=conflict.body}={}) {
  const ui=stateStore({draft:{id:'helper',label:'My helper draft',capabilities:['verse.members.view'],expectedRolesRevision:revision}});
  const calls=[],op=operationHarness();
  const read={state:'ready',load:async()=>{calls.push({method:'get'});if(!reload)read.state='error';return reload;}};
  const roles=[{id:'helper',label:'Helper',capabilities:['verse.members.view']},...removed.body.roles];
  const bindings={read,op,roles,editing:'helper',flight:{current:false},base:'/verses/71/roles',commandOutcome,roleWireList,roleSaveRefusal,
    setDraft:ui.set('draft'),setNotice:ui.set('notice'),setBusy:ui.set('busy'),setEditing:ui.set('editing'),setRemoving:ui.set('removing'),
    savedDraft:{discard:()=>{ui.state.discarded=true;}},confirmRora:message=>{ui.state.toast=message;},onChanged:()=>{},
    axios:{put:async(url,body)=>{calls.push({method:'put',url,body});if(error)throw errorFrom(error);return {status:response.status,data:response.body};}}};
  return {ui,calls,op,read,bindings,save:remove=>sourceFunction('commands/pages/CommandRolesPage.jsx','save',{...bindings,draft:ui.state.draft})(remove)};
}
test('role start binds a durable draft to the read revision',()=>{
  const ui=stateStore();const role={id:'helper',label:'Helper',capabilities:['verse.members.view']};
  sourceFunction('commands/pages/CommandRolesPage.jsx','start',{setNotice:ui.set('notice'),setEditing:ui.set('editing'),setDraft:ui.set('draft'),read:{data:conflict.body}})(role);
  assert.equal(ui.state.draft.expectedRolesRevision,conflict.body.rolesRevision);assert.equal(ui.state.draft.id,role.id);
});
for(const remove of [false,true])test(`role ${remove?'removal':'save'} sends the opened revision and fresh-reads confirmed response`,async()=>{
  const h=harness();await h.save(remove);
  assert.deepEqual(h.calls.map(c=>c.method),['put','get']);assert.equal(h.calls[0].body.expectedRolesRevision,'1111111111111111');
  assert.deepEqual(h.calls[0].body.removeRoleIds,remove?['helper']:undefined);
  assert.equal(h.ui.state.discarded,true);assert.equal(h.op.current(),null);
});
test('409 fixture reloads, keeps draft and concurrent role; only explicit second save retries',async()=>{
  const h=harness({error:conflict});await h.save(false);
  assert.deepEqual(h.calls.map(c=>c.method),['put','get']);assert.equal(h.ui.state.draft.label,'My helper draft');
  assert.equal(h.ui.state.draft.expectedRolesRevision,conflict.body.rolesRevision);assert.equal(h.op.current(),null);
  assert.match(h.ui.state.notice,/Roles changed since you opened them/);assert.equal(h.ui.state.discarded,undefined);
  h.bindings.roles=conflict.body.roles;h.bindings.axios.put=async(url,body)=>{h.calls.push({method:'put',url,body});return {status:200,data:{roles:body.roles}};};
  await h.save(false);const retry=h.calls.filter(c=>c.method==='put')[1];
  assert.equal(retry.body.expectedRolesRevision,conflict.body.rolesRevision);
  assert.equal(retry.body.roles.find(r=>r.id==='greeter').label,'Greeter');assert.equal(retry.body.roles.find(r=>r.id==='helper').label,'My helper draft');
});
test('failed conflict reload keeps draft and prevents another write',async()=>{
  const h=harness({error:conflict,reload:null});await h.save(false);await h.save(false);
  assert.equal(h.ui.state.draft.label,'My helper draft');assert.equal(h.calls.filter(c=>c.method==='put').length,1);
});
test('missing or malformed read revision never sends or journals an unguarded save',async()=>{
  for(const revision of ['',undefined,'INVALID','1234']) {const h=harness({revision:revision??''});await h.save(false);assert.equal(h.calls.length,0);assert.equal(h.op.current(),null);assert.match(h.ui.state.notice,/unavailable/);}
});
test('invalid revision server response is a failed save, never a validation instruction or raw code',async()=>{
  const h=harness({error:{status:400,body:{code:'ROLES_REVISION_INVALID',error:'expectedRolesRevision must be 16 lowercase hex'}}});await h.save(false);
  assert.match(h.ui.state.notice,/couldn’t be saved/);assert.doesNotMatch(h.ui.state.notice,/hex|revision|ROLES_REVISION/);assert.equal(h.ui.state.discarded,undefined);assert.equal(h.op.current(),null);
});

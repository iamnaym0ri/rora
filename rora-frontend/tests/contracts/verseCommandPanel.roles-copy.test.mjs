import test from 'node:test';
import assert from 'node:assert/strict';
import {roleSaveRefusal} from '../../src/commands/memberGovernance.js';
import {CUSTOM_ROLE_REJECTION, normalizeCustomRoles} from '../../../backend-logic/verseArch/authority/verseAuthority.js';

test('every server role rejection has readable copy without exposing the reason code',()=>{
  for(const reason of Object.values(CUSTOM_ROLE_REJECTION)) {
    const message=roleSaveRefusal({rejectedRoles:[{id:'helper',reason}]},[{id:'helper',label:'Library helper'}]);
    assert.match(message,/Library helper/);
    assert.doesNotMatch(message,new RegExp(reason));
    assert.ok(message.endsWith('.'));
    assert.doesNotMatch(message,/This role was refused/);
  }
});
test('real validator errors preserve every actionable reason',()=>{
  const roles=[{id:'unsupported',label:'Unsupported',capabilities:['made.up']},{id:'owner_only',label:'Owner only',capabilities:['verse.settings.manage']}];
  const {rejected}=normalizeCustomRoles(roles);
  assert.equal(rejected.length,2);
  const message=roleSaveRefusal({rejectedRoles:rejected},roles);
  assert.match(message,/no longer recognised/);assert.match(message,/only to the owner/);
});
test('over-limit from the real validator explains how to proceed',()=>{
  const roles=Array.from({length:9},(_,i)=>({id:`helper_${i}`,label:`Helper ${i}`,capabilities:['verse.members.view']}));
  const message=roleSaveRefusal({rejectedRoles:normalizeCustomRoles(roles).rejected},roles);
  assert.match(message,/Helper 8/);assert.match(message,/remove an unused role/);
});
test('ordinary-save conflict names server roles, including a role missing from the stale draft',()=>{
  const message=roleSaveRefusal({code:'ROLE_IN_USE',roles:[{id:'new_role',label:'New volunteers',holderCount:3},{id:'curators',holderCount:1}]},[]);
  assert.match(message,/“New volunteers”, “curators” still have members/);
  assert.match(message,/Nothing was saved/);assert.match(message,/draft is kept/);
});
test('unknown reason remains a safe refusal; unrelated errors use the command boundary',()=>{
  assert.equal(roleSaveRefusal({code:'UNRELATED'}),null);
  assert.match(roleSaveRefusal({rejectedRoles:[{reason:'sensitive internal detail'}]}),/This role was refused/);
});

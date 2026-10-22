import test from 'node:test';
import assert from 'node:assert/strict';
import { commentCapabilities, commentMuteFailure, commentMuteNotice } from './commentCapabilities.js';
import { readCommentWindow } from './readCommentWindow.js';
test('Verse writing depends on server access, and refresh keeps that decision', async () => {
  const resource={recipeKey:'profile_verse',readEndpoint:'/fixture',native:false,readRows:data=>data.comments};
  for (const access of ['counts_only','read_only','read_write',undefined]) {
    const response={comments:[],commentAccess:access};
    assert.equal(commentCapabilities(resource,response).canComment,access==='read_write');
    const refreshed=await readCommentWindow({resource,get:async()=>({data:response})});
    assert.deepEqual(commentCapabilities(resource,refreshed),commentCapabilities(resource,response));
  }
  assert.equal(commentCapabilities({native:true},{capabilities:{canComment:false,canReply:true}}).canReply,true);
});

test('Q5 Main mute survives refresh; old and Main-native API responses stay writable', async () => {
  const resource = { native: false, readEndpoint: '/fixture', readRows: data => data.comments };
  assert.deepEqual(commentCapabilities(resource, {}), { canComment: true, canReply: true });
  assert.deepEqual(commentCapabilities(resource, { canComment: false }), { canComment: false, canReply: false });
  const response = { comments: [], canComment: false, mutedUntil: '2027-01-01T12:00:00Z' };
  const refreshed = await readCommentWindow({ resource, get: async () => ({ data: response }) });
  assert.deepEqual(commentCapabilities(resource, refreshed), { canComment: false, canReply: false, muted: true, mutedUntil: response.mutedUntil });
  assert.equal(commentMuteFailure({ response: { status: 503, data: { code: 'comment_muted' } } }), null);
  assert.deepEqual(commentMuteFailure({ response: { status: 403, data: { code: 'comment_muted' } } }), { canComment: false, canReply: false, muted: true, mutedUntil: null });
  assert.equal(commentMuteNotice('invalid'), 'Muted in this Verse for now.');
  assert.deepEqual(commentCapabilities({ native: true }, { capabilities: { canComment: false, canReply: false, mutedUntil: response.mutedUntil } }), commentCapabilities(resource, response));
});

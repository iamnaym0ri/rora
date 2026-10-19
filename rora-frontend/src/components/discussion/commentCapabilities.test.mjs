import test from 'node:test';
import assert from 'node:assert/strict';
import { commentCapabilities } from './commentCapabilities.js';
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

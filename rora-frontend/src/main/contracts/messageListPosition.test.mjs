import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationMemory, attachConversationMemoryBoundary } from '../messages/lib/conversationMemory.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';

const position = (id, scrollTop) => ({ scrollTop, anchor: { messageId: id, offset: -12 } });
test('list tabs retain separate identity anchors without changing conversation contents', () => {
  const memory = createConversationMemory();
  memory.rememberThreads(1, [{ id: 'same-name-a' }, { id: 'same-name-b' }]);
  memory.rememberConversation(1, 'chat', [{ id: 'message' }]);
  memory.rememberListPosition(1, 'dms', position('same-name-b', 620));
  memory.rememberListPosition(1, 'lookInto', position('v:920', 890));
  assert.deepEqual(memory.listPosition(1, 'dms'), position('same-name-b', 620));
  assert.deepEqual(memory.listPosition(1, 'lookInto'), position('v:920', 890));
  assert.equal(memory.threads(1).length, 2);
  assert.deepEqual(memory.conversation(1, 'chat').rows, [{ id: 'message' }]);
});
test('only the two tab keys are stored and only position metadata is retained', () => {
  const memory = createConversationMemory();
  memory.rememberListPosition(1, 'dms', { ...position('row', 500), privateRows: ['not retained'] });
  for (let i = 0; i < 30; i++) memory.rememberListPosition(1, `arbitrary-${i}`, position('row', i));
  assert.equal(memory.listPosition(1, 'arbitrary-0'), null);
  assert.deepEqual(memory.listPosition(1, 'dms'), position('row', 500));
  memory.rememberListPosition(1, 'dms', { scrollTop: NaN });
  assert.deepEqual(memory.listPosition(1, 'dms'), position('row', 500));
});
test('saved snapshots and returned anchors do not share mutable references', () => {
  const memory = createConversationMemory(), original = position('row', 500);
  memory.rememberListPosition(1, 'dms', original);
  original.anchor.messageId = 'changed';
  const read = memory.listPosition(1, 'dms'); read.anchor.offset = 400; read.scrollTop = 0;
  assert.deepEqual(memory.listPosition(1, 'dms'), position('row', 500));
});
test('another account never inherits tab position and claiming it retires prior memory', () => {
  const memory = createConversationMemory();
  memory.rememberListPosition(1, 'lookInto', position('v:920', 890));
  assert.equal(memory.listPosition(2, 'lookInto'), null);
  memory.rememberListPosition(2, 'dms', position('new-account', 100));
  assert.equal(memory.listPosition(1, 'lookInto'), null);
  assert.deepEqual(memory.listPosition(2, 'dms'), position('new-account', 100));
});
test('same-account session reset, logout and explicit forget clear both tab positions', () => {
  const memory = createConversationMemory(), boundary = createSessionBoundary();
  attachConversationMemoryBoundary(memory, boundary);
  for (const next of [1, null]) {
    memory.rememberListPosition(1, 'dms', position('dm', 100));
    memory.rememberListPosition(1, 'lookInto', position('verse', 200));
    boundary.reset(next);
    assert.equal(memory.listPosition(1, 'dms'), null); assert.equal(memory.listPosition(1, 'lookInto'), null);
  }
  memory.rememberListPosition(1, 'dms', position('dm', 100)); memory.forget();
  assert.equal(memory.listPosition(1, 'dms'), null);
});

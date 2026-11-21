import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from './recoveryStore.js';
import { createSessionBoundary } from './sessionBoundary.js';
import { createReliableActions, snapshotCarriesMedia, MEDIA_ATTEMPT_TIMEOUT_MS } from './reliableActions.js';

// Release 2.2.19q, list 01 item 1 ("gifs dont send"): a GIF-only DM send is
// media the server imports before it answers, so it gets the media bound.
const gifField = ['gif', JSON.stringify({ type: 'gif', provider: 'giphy', providerId: 'abc', url: 'https://media.giphy.com/media/abc/giphy.gif' })];

test('a provider GIF counts as media in form and JSON snapshots; text does not', () => {
  assert.equal(snapshotCarriesMedia({ format: 'form', fields: [['threadId', '1'], gifField], files: [] }), true);
  assert.equal(snapshotCarriesMedia({ format: 'json', fields: { threadId: 1, gif: { provider: 'giphy' } }, files: [] }), true);
  assert.equal(snapshotCarriesMedia({ format: 'form', fields: [['threadId', '1']], files: [{ name: 'a.png' }] }), true);
  assert.equal(snapshotCarriesMedia({ format: 'form', fields: [['threadId', '1'], ['text', 'gif']], files: [] }), false);
  assert.equal(snapshotCarriesMedia({ format: 'json', fields: { threadId: 1, text: 'hi' }, files: [] }), false);
  assert.equal(snapshotCarriesMedia(null), false);
});

function fixture() {
  const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) };
  const store = createRecoveryStore({ storage }), boundary = createSessionBoundary(); boundary.reset(7);
  const flights = [];
  const http = { post: (endpoint, body, { signal }) => new Promise((resolve, reject) => {
    flights.push({ signal, resolve });
    signal.addEventListener('abort', () => reject(Object.assign(Error('aborted'), { code: 'ERR_CANCELED' })), { once: true });
  }), get: async () => { throw Object.assign(Error('missing'), { response: { status: 404, data: { code: 'operation_not_found' } } }); } };
  return { action: createReliableActions({ store, boundary, http, uuid: () => 'op-1' }), flights };
}

test('a GIF-only send is not cut off at 30 s; a text send still is', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const gif = fixture();
    const sent = gif.action.run(7, 'dm:gif', { kind: 'main_message', endpoint: '/rora/main/messages/send', snapshot: { format: 'form', fields: [['threadId', '1'], gifField], files: [] } });
    for (let i = 0; i < 20 && !gif.flights.length; i++) await Promise.resolve();
    assert.equal(gif.flights.length, 1);
    mock.timers.tick(31_000);
    assert.equal(gif.flights[0].signal.aborted, false, 'the server is still importing the GIF at 31 s');
    gif.flights[0].resolve({ status: 201, data: { payload: { id: 9 } } });
    assert.equal((await sent).data.payload.id, 9);

    const text = fixture();
    const typed = text.action.run(7, 'dm:text', { kind: 'main_message', endpoint: '/rora/main/messages/send', snapshot: { format: 'json', fields: { threadId: 1, text: 'hi' }, files: [] } });
    for (let i = 0; i < 20 && !text.flights.length; i++) await Promise.resolve();
    mock.timers.tick(31_000);
    assert.equal(text.flights[0].signal.aborted, true);
    await assert.rejects(typed);
    assert.equal(MEDIA_ATTEMPT_TIMEOUT_MS, 900_000);
  } finally {
    mock.timers.reset();
  }
});

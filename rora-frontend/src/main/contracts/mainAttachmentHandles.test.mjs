// Exercise the real non-React submissionHandle wiring with injected browser
// singletons. This is not a mounted component or native observation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';
import { MAIN_STAGED_ENDPOINT } from '../messages/lib/mainAttachmentActions.js';

const data = new Map(), calls = [];
const store = createRecoveryStore({ storage: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) } });
const boundary = createSessionBoundary(); boundary.reset(90001);
let receipt = null;
const http = {
  get: async url => { calls.push(['GET', url]); if (receipt) return { data: { result: receipt } }; throw Object.assign(Error('missing'), { response: { status: 404, data: { code: 'operation_not_found' } } }); },
  post: async (url, body) => { calls.push(['POST', url, body]); return { data: { message: { id: 'legacy' } } }; },
};
globalThis.__b4MainHandleFixture = { store, boundary, http };
const url = new URL('../../platform/useReliableAction.js', import.meta.url);
let source = await fs.readFile(url, 'utf8');
const replacements = [
  ["import { useCallback, useContext, useEffect, useState } from 'react';", 'const useCallback = null, useContext = null, useEffect = null, useState = null;'],
  ["import { AuthContext } from '../authContext.js';", 'const AuthContext = null;'],
  ["import axios from '../axios.jsx';", 'const axios = globalThis.__b4MainHandleFixture.http;'],
  ["import { recoveryStore } from './browserRecovery.js';", 'const recoveryStore = globalThis.__b4MainHandleFixture.store;'],
  ["import { nativeSessionBoundary } from './sessionBoundary.js';", 'const nativeSessionBoundary = globalThis.__b4MainHandleFixture.boundary;'],
];
for (const [from, to] of replacements) { assert(source.includes(from)); source = source.replace(from, to); }
source = source.replace(/from '(\.\.?\/[^']+)'/g, (_, specifier) => `from '${new URL(specifier, url).href}'`);
const rollbackSource = source.replace(/import \{ MESSAGE_ATTACHMENT_RELEASE \} from '[^']+';/, 'const MESSAGE_ATTACHMENT_RELEASE = { enabled: false };');
assert.notEqual(rollbackSource, source);
const { submissionHandle } = await import(`data:text/javascript;base64,${Buffer.from(rollbackSource).toString('base64')}`);
delete globalThis.__b4MainHandleFixture;
const id = '22222222-2222-4222-8222-222222222222';
const seeded = scope => store.put(90001, `action:${scope}`, { v: 1, id, at: Date.now(), attempts: 1, state: 'unknown', kind: 'main_message', endpoint: MAIN_STAGED_ENDPOINT,
  snapshot: { format: 'main-staged-v1', fields: { threadId: '123', text: 'saved', stagedAttachments: [{ slot: 0, source: { name: 'a.png', type: 'image/png', size: 1, sha256: 'a'.repeat(64) } }] } } }, 'action');

test('existing Main handles still prepare/send through legacy transport', async () => {
  calls.length = 0; const h = submissionHandle(90001, 'legacy', 'main_message', '/rora/main/messages/send');
  const body = new FormData(); body.append('threadId', '123'); body.append('text', 'legacy draft'); body.append('attachments', new File(['a'], 'a.png', { type: 'image/png' }));
  const p = await h.prepare(body); assert.equal(p.row.snapshot.format, 'form');
  await h.send(p.liveFiles); assert.equal(calls.length, 1); assert.equal(calls[0][1], '/rora/main/messages/send');
});
test('staged journal reached through old conversation handle reconciles before any transport and keeps its ID', async () => {
  calls.length = 0; seeded('recover'); receipt = { message: { id: 'original' } };
  const h = submissionHandle(90001, 'recover', 'main_message', '/rora/main/messages/send');
  const result = await h.retry(); assert.equal(result.data.message.id, 'original'); assert.equal(h.get().id, id);
  assert.deepEqual(calls, [['GET', `/rora/main/actions/main_message/${id}`]]); receipt = null;
});
test('unresolved staged journal never rebuilds multipart or falls back through an old handle', async () => {
  calls.length = 0; seeded('unknown');
  const h = submissionHandle(90001, 'unknown', 'main_message', '/rora/main/messages/send');
  await assert.rejects(h.retry(), { code: 'attachment_release_pending' });
  assert.deepEqual(calls, [['GET', `/rora/main/actions/main_message/${id}`]]);
  assert.equal(h.get().state, 'unknown'); assert.equal(h.clear(), false);
});
test('explicit staged handle cannot activate a rolled-back gate', async () => {
  calls.length = 0; const h = submissionHandle(90001, 'closed', 'main_message', MAIN_STAGED_ENDPOINT);
  const form = new FormData(); form.append('threadId', '123'); form.append('attachments', new File(['a'], 'a.png', { type: 'image/png' }));
  await assert.rejects(h.prepare(form), { code: 'attachment_release_pending' }); assert.equal(h.get(), null); assert.deepEqual(calls, []);
});

test('released handle selection stages Main files and routes native journals without affecting text sends', async () => {
  globalThis.__b4MainHandleFixture = { store, boundary, http };
  const releasedSource = source; // Exercise the actual candidate gate, without a fixture override.
  const { submissionHandle: releasedHandle } = await import(`data:text/javascript;base64,${Buffer.from(releasedSource).toString('base64')}`);
  delete globalThis.__b4MainHandleFixture;
  const h = releasedHandle(90001, 'main-released', 'main_message', '/rora/main/messages/send');
  const form = new FormData(); form.append('threadId', '123'); form.append('attachments', new File(['a'], 'a.png', { type: 'image/png' }));
  await h.prepare(form); assert.equal(h.get().endpoint, MAIN_STAGED_ENDPOINT);
  const text = releasedHandle(90001, 'text-released', 'main_message', '/rora/main/messages/send');
  await text.prepare({ threadId: '123', text: 'text only' }); assert.equal(text.get().endpoint, '/rora/main/messages/send');
  const native = releasedHandle(90001, 'native-released', 'native_message', '/rora/main/messages/look-into/operations/:operationId/send');
  await native.prepare({ verseKey: 'aesthetics', verseId: null, threadId: id, text: 'native', files: [new File(['a'], 'a.png', { type: 'image/png' })] });
  assert.equal(native.get().snapshot.format, 'native-staged-v1');
  assert.equal(native.get().snapshot.fields.verseId, null, 'predefined null Verse identity is retained');
});

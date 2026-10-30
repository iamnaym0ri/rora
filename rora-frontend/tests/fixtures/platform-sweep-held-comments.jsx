/* eslint-disable react-refresh/only-export-components -- Standalone local fixture. */
import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import useCommentController from '../../src/components/discussion/useCommentController.js';
import { profileVerseCommentResource } from '../../src/main/profileLibrary/profileVerseCommentResource.js';
import { CommentsBody, CommentsComposer } from '../../src/main/feed/MainCommentsSheet.jsx';
import { commentResource } from '../../src/main/feed/commentModel.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const kind = new URLSearchParams(location.search).get('kind') || 'main';
const packet = { verse: { verseId: 9999, verseName: 'Fixture Verse', verseKey: 'self', recipeKey: kind }, content: { contentId: '9998' } };
const resource = kind === 'profile' || kind === 'card' ? profileVerseCommentResource({ verseId: 9999, name: 'Fixture Verse' }, { card: kind === 'card' }) : commentResource(packet);
// Independent literal server contract shapes, not the client mapper under test.
const target = kind === 'profile' || kind === 'card'
  ? { surface: 'verse_card_comment', target: { type: 'verse_card', id: '9999' }, context: { verseId: '9999' } }
  : ['reader', 'showcase_wall'].includes(kind)
    ? { surface: `${kind === 'reader' ? 'reader' : 'showcase'}_comment`, target: { type: `${kind === 'reader' ? 'reader' : 'showcase'}_work`, id: '9998' }, context: { verseId: '9999', workId: '9998' } }
    : { surface: 'main_comment', target: { type: 'post', id: '9998' }, context: { postId: '9998' } };
nativeSessionBoundary.reset(999);
window.fixtureCalls = []; window.fixtureMode = 'held'; window.fixtureCounts = [];
window.fixtureHeld = JSON.parse(sessionStorage.getItem('fixture-held') || '[]');
const saveHeld = () => sessionStorage.setItem('fixture-held', JSON.stringify(window.fixtureHeld));
window.fixtureRows = [{ id: '9997', verseId: 9999, postId: '9998', userId: 999, canManage: true, isAuthor: true,
  body: 'Existing fixture comment', text: 'Existing fixture comment', author: { displayName: 'Fixture owner' }, createdAt: '2026-10-29T12:00:00Z' }];
window.fixtureResetAccount = () => nativeSessionBoundary.reset(998);
window.fixtureDecide = release => {
  if (release && window.fixtureHeld.length) {
    const held = window.fixtureHeld[0];
    if (held.kind === 'edit') Object.assign(window.fixtureRows[0], { text: held.text, body: held.text, editedAt: '2026-10-29T13:00:00Z' });
    else window.fixtureRows.push({ ...window.fixtureRows[0], id: '9996', text: held.text, body: held.text });
  }
  window.fixtureHeld = []; saveHeld();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const call = { method: config.method, url: config.url, body, params: config.params, operationId: config.headers?.get?.('Idempotency-Key') };
  window.fixtureCalls.push(call);
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { status, data: { code }, config, headers: {} }));
  if (config.method === 'get') {
    if (config.url === '/rora/main/held-text') {
      if (window.fixtureReadFailure) return fail(window.fixtureReadFailure, 'unavailable');
      const result = answer({ ok: true, items: structuredClone(window.fixtureHeld) });
      if (window.fixtureDelayRead) return new Promise(resolve => { window.fixtureFinishRead = () => resolve(result); });
      return result;
    }
    if (config.url.startsWith('/rora/main/actions/')) return window.fixtureReceiptFailure ? fail(503, 'unavailable') : window.fixtureReceipt
      ? answer({ ...window.fixtureReceipt, ok: undefined, state: 'held', operationId: config.url.split('/').at(-1) }, 202) : fail(404, 'operation_not_found');
    if (config.url === resource.readEndpoint) {
      if (window.fixtureDenied) return fail(403, 'forbidden');
      return answer({ comments: window.fixtureRows, threads: window.fixtureRows, interactions: window.fixtureRows, commentAccess: 'read_write', capabilities: { canComment: true, canReply: true } });
    }
  }
  if (config.method === 'post' && config.url === resource.endpoint || config.method === 'patch' && config.url === `${resource.readEndpoint}/9997`) {
    const finish = () => {
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      if (window.fixtureMode === 'success') {
        const row = { ...window.fixtureRows[0], id: config.method === 'patch' ? '9997' : '9996', text: body.body || body.text, body: body.body || body.text,
          parentId: body.parentId || body.parentCommentId || null, ...(config.method === 'patch' ? { editedAt: '2026-10-29T13:00:00Z' } : {}) };
        if (config.method === 'patch') window.fixtureRows[0] = row; else window.fixtureRows.push(row);
        return answer({ comment: row, interaction: row }, config.method === 'patch' ? 200 : 201);
      }
      const identity = config.method === 'patch' ? { ...target, target: { type: target.surface, id: '9997' }, context: { ...target.context, commentId: '9997' } } : target;
      const held = { heldId: crypto.randomUUID(), ...identity, kind: config.method === 'patch' ? 'edit' : 'create', text: body.body || body.text, state: 'held', createdAt: new Date().toISOString() };
      const receipt = { ok: true, held: true, code: 'content_held', heldId: held.heldId, ...identity, kind: held.kind, guidelinesPath: 'https://untrusted.invalid', message: 'UNTRUSTED COPY' };
      window.fixtureHeld.push(held); saveHeld(); window.fixtureReceipt = receipt;
      if (window.fixtureMode === 'lost') throw new axios.AxiosError('Fixture lost response', 'ERR_NETWORK', config);
      if (window.fixtureMode === 'malformed') return answer({ ...receipt, target: { type: 'post', id: 'wrong' } }, 202);
      return answer(receipt, 202);
    };
    if (window.fixtureDelaySend) return new Promise(resolve => { window.fixtureFinishSend = () => resolve(finish()); });
    return finish();
  }
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
function Content() {
  const [open, setOpen] = useState(true);
  window.fixtureOpen = setOpen;
  const stableResource = useMemo(() => resource, []);
  const model = useCommentController({ resource: stableResource, accountId: 999, open, mainSurface: kind === 'main' || kind === 'card' || kind === 'profile', onCountChange: (_, delta) => window.fixtureCounts.push(delta) });
  window.fixtureModel = model;
  return <main style={{ padding: 16, background: '#000', color: 'white', minHeight: '100dvh' }}>
    <h1>Isolated {kind} comments</h1>
    {open && <><CommentsBody {...{ model, resource, packet }} /><CommentsComposer {...{ model, resource }} /></>}
  </main>;
}
const user = { id: 999 };
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user }}><MainContext.Provider value={{ user }}><UserModerationProvider><Content /><AppNoticeHost /></UserModerationProvider></MainContext.Provider></AuthContext.Provider></BrowserRouter>);

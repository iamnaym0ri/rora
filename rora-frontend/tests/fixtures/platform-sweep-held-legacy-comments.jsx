/* eslint-disable react-refresh/only-export-components -- standalone local fixture entry */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const params = new URLSearchParams(location.search), variant = params.get('view') || 'phone', control = params.has('control');
const components = control ? {
  phone: () => import('../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx?sweepComments=base'),
  focus: () => import('../../src/blocks/features/grunge/postFocusBlock.jsx?sweepComments=base'),
  profile: () => import('../../src/blocks/features/grunge/aestheticProfileSharedView.jsx?sweepComments=base'),
  old: () => import('../../src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx?sweepComments=base'),
} : {
  phone: () => import('../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx?sweepComments=current'),
  focus: () => import('../../src/blocks/features/grunge/postFocusBlock.jsx?sweepComments=current'),
  profile: () => import('../../src/blocks/features/grunge/aestheticProfileSharedView.jsx?sweepComments=current'),
  old: () => import('../../src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx?sweepComments=current'),
};
const { FixtureComments } = await components[variant]();
nativeSessionBoundary.reset(999);
const initialRow = { id: 11, post_id: 41, user_id: 999, subAccId: 9001, text: 'Existing comment', parent_comment_id: null,
  created_at: '2026-10-30T12:00:00Z', user: { id: 9001, username: 'fixture', name: 'Fixture' } };
const state = JSON.parse(sessionStorage.getItem('legacy-server') || 'null') || { rows: [initialRow], held: [], count: 0 };
const persist = () => sessionStorage.setItem('legacy-server', JSON.stringify(state));
window.fixtureState = state; window.fixtureCalls = []; window.fixtureMode = 'held';
window.fixtureResetAccount = () => nativeSessionBoundary.reset(998);
window.fixtureDecide = release => {
  if (release) for (const item of state.held) {
    if (item.kind === 'edit') state.rows[0].text = item.text;
    else state.rows.push({ ...initialRow, id: Date.now(), text: item.text, parent_comment_id: item.context.parentCommentId ?? null });
  }
  state.held = []; persist();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params });
  const answer = (data, status = 200) => ({ status, data, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture failure', 'ERR_BAD_RESPONSE', config, null,
    { status, data: { code, message: 'UNTRUSTED COPY', guidelinesPath: 'https://untrusted.invalid' }, config, headers: {} }));
  if (config.method === 'get') {
    let response;
    if (config.url === '/rora/main/held-text') {
      if (window.fixtureReadFailure) return fail(window.fixtureReadFailure, 'unavailable');
      const items = structuredClone(state.held);
      response = answer({ ok: true, items: config.params.cursor ? items.slice(1) : items.slice(0, 1), nextCursor: !config.params.cursor && items.length > 1 ? 'fixture-page-2' : null });
    } else if (/^\/verses\/posts\/\d+\/comments$/.test(config.url)) response = answer({ comments: structuredClone(state.rows) });
    else throw Error(`Unexpected fixture GET ${config.url}`);
    if (window.fixtureDelayRead && config.url === '/rora/main/held-text') return new Promise(resolve => { window.fixtureFinishRead = () => resolve(response); });
    return response;
  }
  if (['post', 'patch'].includes(config.method)) {
    const finish = () => {
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      const edit = config.method === 'patch', postId = config.url.split('/')[3], commentId = edit ? config.url.split('/')[5] : null;
      const context = { verseType: body?.verseType || config.params.verseType, postId,
        ...(body?.verseId || config.params?.verseId ? { verseId: String(body?.verseId || config.params.verseId) } : {}),
        ...(edit ? { commentId } : body.parent_comment_id != null ? { parentCommentId: String(body.parent_comment_id) } : {}) };
      if (window.fixtureMode === 'success') {
        const comment = { ...initialRow, id: edit ? Number(commentId) : 22, text: body.text, parent_comment_id: body.parent_comment_id ?? null };
        if (edit) state.rows[0] = comment; else state.rows.push(comment);
        persist(); return answer({ comment });
      }
      const item = { heldId: crypto.randomUUID(), surface: 'verse_comment', target: { type: edit ? 'verse_comment' : 'verse_post', id: edit ? commentId : postId },
        context, kind: edit ? 'edit' : 'create', text: body.text, state: 'held', committed: null, createdAt: new Date().toISOString() };
      state.held.push(item); persist();
      if (window.fixtureMode === 'lost') throw new axios.AxiosError('Lost response', 'ERR_NETWORK', config);
      return answer({ ...item, ...(window.fixtureMode === 'malformed' ? { context: { ...context, postId: '999' } } : {}), ok: true, held: true, code: 'content_held' }, 202);
    };
    if (window.fixtureDelaySend) return new Promise(resolve => { window.fixtureFinishSend = () => resolve(finish()); });
    return finish();
  }
  throw Error(`Unexpected fixture mutation ${config.method}`);
};
function Fixture() {
  const [postId, setPostId] = useState(41);
  window.fixtureSwitch = setPostId;
  const bump = delta => { state.count += delta; persist(); };
  return <div className="rora-verse-runtime is-phone" data-archetype="aesthetic" style={{ maxWidth: 680, padding: 12 }}>
    <FixtureComments open postId={postId} verseType="aesthetics" verseId={81} viewerUserId={999} viewerSubAccId={9001} viewerUsername="fixture"
      cfg={{ autoFetch: true, getComments: '/verses/posts/:postId/comments', addComment: '/verses/posts/:postId/comments' }}
      onClose={() => {}} onCountDelta={bump} onOptimisticAdd={() => bump(1)} onOptimisticRollback={() => bump(-1)} />
  </div>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: 999 } }}><Fixture /><AppNoticeHost /></AuthContext.Provider></BrowserRouter>);

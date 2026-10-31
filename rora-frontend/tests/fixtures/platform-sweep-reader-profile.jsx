/* eslint-disable react-refresh/only-export-components -- Isolated actual runtime and overlay fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import useReaderRuntime from '../../src/blocks/features/reader/useReaderRuntime.js';
import ReaderOverlays from '../../src/blocks/features/reader/parts/ReaderOverlays.jsx';
import { READER_PROFILE_OPERATION } from '../../src/blocks/features/reader/readerProfileReview.js';
import '../../src/index.css';
import '../../src/verse-reader.css';
import '../../src/verse-reader-ink-archive.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(999);
const initial = { profile: { subaccountId: '9997', displayName: 'Reader Fixture', bio: 'Original biography', links: [], avatar: null, savedWorks: [] }, held: [], operations: {} };
const state = JSON.parse(sessionStorage.getItem('reader-profile-fixture') || 'null') || initial;
const persist = () => sessionStorage.setItem('reader-profile-fixture', JSON.stringify(state));
window.fixtureState = state; window.fixtureCalls = []; window.fixtureMode = 'held'; window.fixtureStorage = recoveryStore;
window.fixtureDecide = (status, reason) => {
  state.held.forEach(item => { state.operations[item.operation.id] = { ...item, state: status, reason, committed: status === 'released' ? true : status === 'unresolved' ? null : false, text: undefined }; });
  if (status === 'released' || reason === 'operation_committed') state.profile.bio = 'Canonical reviewed biography';
  state.held = []; persist();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params,
    operationId: config.headers?.get?.('Idempotency-Key'), csrf: Boolean(config.headers?.get?.('X-CSRF-Token')), credentials: config.withCredentials });
  const answer = (data, status = 200) => ({ data, status, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { data: { code }, status, config, headers: {} }));
  if (config.method === 'get') {
    if (config.url.endsWith('/reader/runtime')) return answer({ runtime: { viewer: state.profile, capabilities: { canEditOwnProfile: true }, identity: { curator: state.profile } } });
    if (config.url.endsWith('/reader/works')) return answer({ works: [], nextCursor: null });
    if (config.url.endsWith('/resources')) return answer({ ok: true, resources: [], nextCursor: null, viewer: {} });
    if (config.url.includes('/reader/profiles/')) {
      const id = config.url.split('/').at(-1);
      const result = answer({ profile: { ...structuredClone(state.profile), subaccountId: id, ...(id !== '9997' ? { displayName: 'Other Fixture', bio: 'Other biography' } : {}) }, canEdit: id === '9997' && !window.fixtureDenied });
      return window.fixtureDelayRead ? new Promise(resolve => { window.fixtureFinishRead = () => resolve(result); }) : result;
    }
    if (config.url === '/rora/main/held-text') {
      if (window.fixtureReadFailure) return fail(503, 'unavailable');
      return answer(window.fixturePages?.[config.params.cursor || 'first'] || { ok: true, nextCursor: null, items: structuredClone(state.held) });
    }
    if (config.url === '/rora/main/held-text/operation') {
      if (window.fixtureStatusFailure) return fail(503, 'unavailable');
      const item = state.operations[config.params.operationId];
      return item ? answer({ ok: true, item: structuredClone(item) }) : fail(404, 'held_text_not_found');
    }
  }
  if (config.method === 'patch' && config.url.endsWith('/reader/profiles/me')) {
    const finish = () => {
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      if (window.fixtureMode === 'invalid') return fail(400, 'READER_PROFILE_INVALID');
      if (window.fixtureMode === 'limited') return fail(429, 'RATE_LIMITED');
      if (window.fixtureMode === 'success') { state.profile = { ...state.profile, ...body }; persist(); return answer({ profile: structuredClone(state.profile) }); }
      if (window.fixtureMode === 'lost-normal') { state.profile = { ...state.profile, ...body }; persist(); throw Error('Lost normal ACK'); }
      if (window.fixtureMode === 'malformed-normal') return answer({ profile: { subaccountId: '9996' } });
      const operation = { scope: READER_PROFILE_OPERATION, id: config.headers.get('Idempotency-Key') };
      const item = { heldId: crypto.randomUUID(), surface: 'verse_profile', target: { type: 'verse_profile', id: '9999' }, context: { verseId: '9999' },
        kind: 'edit', state: 'held', committed: null, operation, heldFields: ['displayName', 'bio', 'links'], notApplied: Object.hasOwn(body, 'avatar') ? ['avatar'] : [],
        text: [body.displayName, body.bio].join('\n'), createdAt: new Date().toISOString(), deliveryUnconfirmed: window.fixtureMode === 'uncertain' };
      state.held.push(item); state.operations[operation.id] = item; persist();
      if (window.fixtureMode === 'lost') throw Error('Lost held ACK');
      if (window.fixtureMode === 'malformed') { state.operations[operation.id] = { ...item, heldFields: ['bio'] }; return answer({ ...item, heldFields: ['bio'], ok: true, code: 'content_held', held: true }, 202); }
      return answer({ ...item, ok: true, code: 'content_held', held: true, message: 'untrusted-copy', guidelinesPath: 'https://untrusted.invalid' }, 202);
    };
    return window.fixtureDelaySave ? new Promise((resolve, reject) => { window.fixtureFinishSave = () => { try { resolve(finish()); } catch (error) { reject(error); } }; }) : finish();
  }
  if (config.method === 'delete' && config.url.includes('/reader/profile/media/')) return answer({ ok: true });
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
function Reader() {
  const model = useReaderRuntime({ verseId: '9999', verseType: 'fixture', manifest: null }); window.fixtureModel = model;
  return <div className="rd rd-ink" style={{ minHeight: '100vh' }}>
    <div><button onClick={() => model.actions.openProfile('9997')}>Open own profile</button><button onClick={() => model.actions.openProfile('9996')}>Open other profile</button></div>
    <output aria-label="Fixture toast">{model.presentation.toast}</output>
    <ReaderOverlays presentation={model.presentation} actions={model.actions} works={[]} verseTitle="Fixture Reader" />
  </div>;
}
function Fixture() {
  const [account, setAccount] = useState(999);
  window.fixtureRetire = () => { nativeSessionBoundary.reset(null); setAccount(null); };
  return <BrowserRouter><AuthContext.Provider value={{ user: account ? { id: account } : null }}><VerseContext.Provider value={{ verseId: '9999' }}><Reader /></VerseContext.Provider></AuthContext.Provider></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);

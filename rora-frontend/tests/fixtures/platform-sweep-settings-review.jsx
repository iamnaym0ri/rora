/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { VerseContext } from '../../src/verseContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import VerseSettingsBlock from '../../src/blocks/features/settingsBlock.jsx';
import AestheticPhoneSettings from '../../src/verses/aestheticPhone/AestheticPhoneSettings.jsx';
import BaselineSettings from '../../src/blocks/features/settingsBlock.jsx?sweep-settings-baseline';
import BaselinePhoneSettings from '../../src/verses/aestheticPhone/AestheticPhoneSettings.jsx?sweep-settings-baseline';
import { SETTINGS_OPERATION, mergeSettingsPatch, settingsReviewScope } from '../../src/verses/settingsReview.js';
import '../../src/index.css';
import '../../src/verse.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(999);
const query = new URLSearchParams(location.search);
const initial = { settings: { profile: { username: 'fixture', displayName: 'Fixture Member', bio: 'Original biography', pfp: '', banner: '' }, ui: { compactMode: false } }, held: [], operations: {} };
const state = JSON.parse(sessionStorage.getItem('settings-fixture') || 'null') || initial;
const persist = () => sessionStorage.setItem('settings-fixture', JSON.stringify(state));
window.fixtureState = state; window.fixtureCalls = []; window.fixtureMode = 'held'; window.fixtureStorage = recoveryStore;
window.fixtureDecide = status => {
  state.held.forEach(item => { state.operations[item.operation.id] = { ...item, state: status, committed: status === 'released' ? true : status === 'unresolved' ? null : false,
    reason: status === 'released' ? 'operation_committed' : null, text: undefined }; });
  if (status === 'released') state.settings.profile.bio = 'Canonical reviewed biography';
  state.held = []; persist();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params, operationId: config.headers?.get?.('Idempotency-Key') });
  const answer = (data, status = 200) => ({ data, status, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { data: { code }, status, config, headers: {} }));
  if (config.method === 'get' && config.url === '/verses/settings') {
    if (window.fixtureDenied) return fail(403, 'forbidden');
    const response = answer({ ok: true, settings: structuredClone(state.settings) });
    return window.fixtureDelayRead ? new Promise(resolve => { window.fixtureFinishRead = () => resolve(response); }) : response;
  }
  if (config.method === 'get' && config.url === '/rora/main/held-text') {
    if (window.fixtureReadFailure) return fail(503, 'unavailable');
    return answer(window.fixturePages?.[config.params.cursor || 'first'] || { ok: true, nextCursor: null, items: structuredClone(state.held) });
  }
  if (config.method === 'get' && config.url === '/rora/main/held-text/operation') {
    if (window.fixtureStatusFailure) return fail(503, 'unavailable');
    const item = state.operations[config.params.operationId];
    const response = item ? answer({ ok: true, item: structuredClone(item) }) : null;
    if (window.fixtureDelayStatus && response) return new Promise(resolve => { window.fixtureFinishStatus = () => resolve(response); });
    return response || fail(404, 'held_text_not_found');
  }
  if (config.method === 'patch' && config.url === '/verses/settings') {
    const finish = () => {
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      if (window.fixtureMode === 'success' || window.fixtureMode === 'lost-normal') {
        state.settings = mergeSettingsPatch(state.settings, body.patch); persist();
        if (window.fixtureMode === 'lost-normal') throw Error('Lost normal ACK');
        return answer({ ok: true, settings: structuredClone(state.settings) });
      }
      if (window.fixtureMode === 'malformed-normal') return answer({ ok: true });
      const operation = { scope: SETTINGS_OPERATION, id: config.headers.get('Idempotency-Key') };
      const item = { heldId: crypto.randomUUID(), ...settingsReviewScope(body.verseId, body.verseType), operation,
        kind: 'edit', state: 'held', committed: null, heldFields: Object.keys(body.patch.profile).map(key => `patch.profile.${key}`), notApplied: [],
        text: Object.values(body.patch.profile).join('\n'), createdAt: new Date().toISOString(), deliveryUnconfirmed: window.fixtureMode === 'uncertain' };
      state.held.push(item); state.operations[operation.id] = item; persist();
      if (window.fixtureMode === 'lost') throw Error('Lost held ACK');
      if (window.fixtureMode === 'malformed') { item.heldFields = ['patch.profile.username']; return answer({ ...item, ok: true, held: true, code: 'content_held' }, 202); }
      return answer({ ...item, ok: true, held: true, code: 'content_held', message: 'untrusted-copy', guidelinesPath: 'https://untrusted.invalid' }, 202);
    };
    return window.fixtureDelaySave ? new Promise((resolve, reject) => { window.fixtureFinishSave = () => { try { resolve(finish()); } catch (error) { reject(error); } }; }) : finish();
  }
  if (config.url === '/verses/settings/reset') return answer({ ok: true, settings: initial.settings });
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
function Fixture() {
  const [account, setAccount] = useState(999), [verse, setVerse] = useState(query.has('predefined') ? null : '9999'), [open, setOpen] = useState(true);
  window.fixtureRetire = () => { nativeSessionBoundary.reset(null); setAccount(null); };
  window.fixtureSwitchVerse = () => setVerse('9998');
  const context = { verseRuntime: { userId: account, verseId: verse, verseType: 'aesthetics' }, routeState: { settings: { section: 'profile' } },
    userSubAccount: { id: '9997', versetype: 'aesthetics' }, patchUserSubAccount: () => {}, refetchVerseSettings: () => {} };
  const Generic = query.has('baseline') ? BaselineSettings : VerseSettingsBlock;
  const Phone = query.has('baseline') ? BaselinePhoneSettings : AestheticPhoneSettings;
  return <BrowserRouter><VerseContext.Provider value={context}><button onClick={() => setOpen(true)}>Open settings fixture</button>
    <div className={query.has('generic') ? 'rora-verse-runtime' : 'rora-verse-runtime is-phone'} data-archetype="aesthetic" style={{ minHeight: '100vh' }}>
    {open ? query.has('generic') ? <Generic /> : <Phone onClose={() => setOpen(false)} /> : null}
    </div></VerseContext.Provider></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);

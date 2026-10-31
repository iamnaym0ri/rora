/* eslint-disable react-refresh/only-export-components -- Local synthetic-account fixture. */
import React, { useState } from 'react';
import { parentControlsData, parentUsageData } from './parent-controls-data.mjs';
import { parentData, dataEvent } from './parent-data.mjs';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'react-hot-toast';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import SettingsPage from '../../src/main/settings/SettingsPage.jsx';
import SettingsParentLink from '../../src/main/settings/components/SettingsParentLink.jsx';
import { buildDefaultSettings } from '../../src/main/settings/settingsRegistry.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import useMainInbox from '../../src/main/inbox/useMainInbox.js';
import useMainSettings from '../../src/main/settings/hooks/useMainSettings.js';
import useVerseRootSettings from '../../src/main/verseSettings/hooks/useVerseRootSettings.js';
import { buildVerseSystemDefaults } from '../../src/main/verseSettings/verseSettingsRegistry.js';
import { parentLinkChanges } from '../../src/main/settings/parentLinkRuntime.js';
import '../../src/index.css';
import '../../src/App.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const query = new URLSearchParams(location.search), role = query.get('role') || 'teen';
const user = { id: role === 'parent' ? 998 : 999, username: `fixture-${role}`, name: `Fixture ${role}` };
nativeSessionBoundary.reset(user.id);
const linkId = '22222222-2222-4222-8222-222222222222';
const teen = { userId: 999, username: 'fixture-teen', displayName: 'Fixture teen', pfp: null };
const parent = { userId: 998, username: 'fixture-parent', displayName: 'Fixture parent', pfp: null };
const invitation = state => ({ invitationId: linkId, state, role, teen, parent: { username: parent.username }, sentAt: '2026-10-30T00:00:00Z', expiresAt: '2030-01-01T00:00:00Z', closedAt: null, closeReason: null, revision: 1 });
const link = state => ({ linkId, state, role, teen, parent, teenConfirmedAt: '2026-10-30T00:00:00Z', parentConfirmedAt: '2026-10-30T00:01:00Z', endedAt: null, endedBy: null, endReason: null, revision: 2 });
const state = { ok: true, version: 'parent-link-2026-10-30.5', asTeen: role === 'teen' ? { eligibility: { canInvite: !query.has('region'), reasons: query.has('region') ? ['region_required'] : [], region: query.has('region') ? null : 'US-TX' }, invitation: null, link: null } : null,
  asParent: role === 'parent' ? { invitations: [invitation('invited')], links: [], capacity: { active: query.has('capacity') ? 5 : 0, max: 5 } } : null };
if (query.has('active')) {
  if (role === 'teen') { state.asTeen.link = link('active'); state.asTeen.eligibility.canInvite = false; }
  else { state.asParent.invitations = []; state.asParent.links = [link('active')]; state.asParent.capacity.active = 1; }
}
if (query.has('ineligible')) { state.asTeen = null; state.asParent = null; }
const controls = parentControlsData(role), usage = parentUsageData();
window.fixtureControls = controls; window.fixtureUsage = usage;
window.fixtureState = state; window.fixtureCalls = []; window.fixtureRecovery = recoveryStore;
window.fixtureSettings = { settings: buildDefaultSettings(user), meta: { minorMode: { active: role === 'teen', limits: {} } } };
window.fixtureSettings.settings.privacy.directMessagePolicy = 'friends';
window.fixtureVerseSettings = { verseSystem: buildVerseSystemDefaults(), joinedVerses: [], meta: { minorMode: { active: role === 'teen', limits: {} } } };
window.fixtureInboxRows = [];
window.fixtureInvalidate = detail => parentLinkChanges.publish(user.id, nativeSessionBoundary.capture(), detail);
window.fixtureData = parentData();
window.fixtureEvents = [{ ok: true, events: [dataEvent()], nextCursor: 'older' }, { ok: true, events: [dataEvent(2, 'data_deleted')], nextCursor: null }];
let operation = null;
window.fixtureDataReceipt = () => { const saved = recoveryStore.get(user.id, `mutation:parent-link:data:${linkId}`); operation = { operationId: saved.id, kind: 'data_deleted', status: 200, result: { ok: true, operationId: saved.id, deleted: saved.body.scopes, notDeleted: [] } }; };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  const operationId = config.headers?.get?.('Idempotency-Key');
  window.fixtureCalls.push({ method: config.method, url: config.url, body, operationId, params: config.params,
    csrfPresent: Boolean(config.headers?.get?.('X-CSRF-Token')), credentials: config.withCredentials,
    pendingBeforeSend: config.method === 'post' ? recoveryStore.get(user.id, config.url.endsWith('/data/delete') ? `mutation:parent-link:data:${linkId}` : 'mutation:parent-link:lifecycle') : config.method === 'put' ? recoveryStore.get(user.id, `mutation:parent-link:controls:${linkId}`) : null });
  const answer = (data, status = 200) => ({ data: structuredClone({ ...data, ...(config.url.includes('/parent-link') ? { version: 'parent-link-2026-10-30.5' } : {}) }), status, config, headers: {} });
  const fail = (status, data) => Promise.reject(new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { data, status, config, headers: {} }));
  if (config.url.startsWith('/rora/main/inbox/v2')) return answer({ version: 2, account: user.id, count: 0, events: window.fixtureInboxRows, hasMore: false, nextCursor: null, snapshotToken: 'fixture' });
  if (config.url.includes('/parent-link/operations/')) {
    if (window.fixtureStatusFail) return fail(503, { code: 'parent_link_unavailable' });
    return operation ? answer({ ok: true, operation }) : fail(404, { code: 'parent_link_operation_not_found' });
  }
  if (/\/(data|data\/download|data\/delete|events)$/.test(config.url)) {
    if (window.fixtureDataGone) return fail(404, { code: 'parent_link_not_found' });
    if (window.fixtureDataReadFail) return fail(503, { code: 'parent_link_unavailable' });
    if (config.url.endsWith('/events')) return answer(window.fixtureEvents.shift());
    if (config.method === 'get') {
      if (window.fixtureDataDelay) await new Promise(resolve => { window.fixtureDataResolve = resolve; });
      return answer(window.fixtureData);
    }
    if (config.method !== 'post' || !config.url.endsWith('/data/delete')) throw Error('Unexpected data request');
    if (window.fixtureDataRefusal) return fail(window.fixtureDataRefusal.status, { code: window.fixtureDataRefusal.code });
    if (window.fixtureDataUnknown) throw new axios.AxiosError('Fixture unknown deletion', 'ECONNABORTED', config);
    const result = { ok: true, operationId, deleted: body.scopes.filter(scope => scope !== 'usage'), notDeleted: body.scopes.includes('usage') ? [{ scope: 'usage', reason: 'legal_hold' }] : [] };
    operation = { operationId, kind: 'data_deleted', status: 200, result };
    if (window.fixtureDataLost) throw new axios.AxiosError('Fixture lost receipt', 'ECONNABORTED', config);
    return answer(result);
  }
  if (config.url.endsWith('/controls') || config.url.endsWith('/usage')) {
    if (window.fixtureControlsGone) return fail(409, { code: 'parent_link_not_active' });
    if (config.method === 'get') {
      if (window.fixtureControlsReadFail) return fail(503, { code: 'parent_link_unavailable' });
      if (window.fixtureControlsDelayRead) await new Promise(resolve => { window.fixtureControlsResolveRead = resolve; });
      return answer(config.url.endsWith('/usage') ? usage : controls);
    }
    if (config.method !== 'put') throw Error('Unexpected controls request');
    if (window.fixtureControlsRefusal) return fail(window.fixtureControlsRefusal.status, { code: window.fixtureControlsRefusal.code });
    if (window.fixtureControlsLoseBefore) throw new axios.AxiosError('Fixture transport lost', 'ECONNABORTED', config);
    const replay = operation?.operationId === operationId;
    if (!replay) {
      if (body.revision !== controls.controls.revision) return fail(409, { code: 'parent_controls_changed', controls: controls.controls });
      for (const [path, value] of Object.entries(body.controls)) controls.controls.controls[path].lockedTo = value;
      if (Object.hasOwn(body, 'dailyLimitMinutes')) controls.controls.dailyLimitMinutes = body.dailyLimitMinutes;
      controls.controls.revision++;
      operation = { operationId, kind: 'controls_changed', status: 200, result: { controls: { link_id: linkId, teen_user_id: 999,
        revision: controls.controls.revision, daily_limit_minutes: controls.controls.dailyLimitMinutes,
        settings_locks: Object.fromEntries(Object.entries(controls.controls.controls).filter(([, row]) => row.lockedTo !== null).map(([path, row]) => [path, row.lockedTo])) } } };
    }
    for (const [path, row] of Object.entries(controls.controls.controls)) {
      if (row.lockedTo !== null) row.effective = row.lockedTo;
      row.loosened = path === 'privacy.profileVisibility' && row.lockedTo === 'public';
    }
    usage.limit.dailyLimitMinutes = controls.controls.dailyLimitMinutes;
    if (window.fixtureControlsLoseAfterRecord) return fail(503, { code: 'parent_link_unavailable' });
    return answer({ ok: true, operationId, controls: controls.controls });
  }
  if (config.url === '/rora/main/parent-link') {
    if (window.fixtureReadFail) return fail(503, { code: 'parent_link_unavailable' });
    if (config.params?.region && state.asTeen && !state.asTeen.invitation && !state.asTeen.link) {
      state.asTeen.eligibility = { canInvite: config.params.region === 'TX', reasons: config.params.region === 'TX' ? [] : ['region_not_supported'], region: `US-${config.params.region}` };
    }
    const captured = structuredClone(state);
    if (window.fixtureDelayRead) await new Promise(resolve => { window.fixtureResolveRead = resolve; });
    return answer(captured);
  }
  if (config.url.startsWith('/rora/main/parent-link/') && config.method === 'post') {
    if (window.fixtureRefusal) return fail(window.fixtureRefusal.status, { code: window.fixtureRefusal.code });
    if (window.fixtureLoseBefore) throw new axios.AxiosError('Fixture lost answer', 'ECONNABORTED', config);
    const kind = config.url.endsWith('/invitations') ? 'invite' : config.url.split('/').at(-1);
    const status = kind === 'invite' ? 201 : 200;
    let result;
    if (kind === 'invite') { state.asTeen.invitation = invitation('invited'); state.asTeen.invitation.parent.username = body.parentUsername; state.asTeen.eligibility.canInvite = false; result = { invitation: state.asTeen.invitation }; }
    if (kind === 'cancel') { state.asTeen.invitation = null; state.asTeen.eligibility.canInvite = true; result = { invitation: invitation('cancelled') }; }
    if (kind === 'accept') { state.asParent.invitations = []; state.asParent.links = [link('active')]; state.asParent.capacity.active++; result = { link: link('active') }; }
    if (kind === 'decline') { state.asParent.invitations = []; result = { invitation: invitation('declined') }; }
    if (kind === 'end') { if (state.asTeen) { state.asTeen.link = null; state.asTeen.eligibility.canInvite = true; } else { state.asParent.links = []; state.asParent.capacity.active = 0; } result = { link: link('ended') }; }
    if (!result) throw Error('Unexpected fixture action');
    operation = { operationId, kind, status, result: structuredClone(result), at: '2026-10-30T00:02:00Z' };
    if (window.fixtureLoseAfter) throw new axios.AxiosError('Fixture lost committed answer', 'ECONNABORTED', config);
    return answer({ ok: true, operationId, ...result }, status);
  }
  if (config.url === '/rora/main/verses/settings-root') {
    if (config.method === 'patch') {
      if (window.fixtureVerseStale) return fail(409, { message: 'Reload Settings and explicitly choose again.' });
      if (window.fixtureVerseDelayPatch) await new Promise(resolve => { window.fixtureVerseResolvePatch = resolve; });
      for (const [key, value] of Object.entries(body.verseSystem)) Object.assign(window.fixtureVerseSettings.verseSystem[key], value);
      return answer(window.fixtureVerseSettings);
    }
    if (window.fixtureVerseFail) return fail(503, { code: 'fixture_unavailable' });
    const captured = structuredClone(window.fixtureVerseSettings);
    if (window.fixtureVerseDelayRead) { window.fixtureVerseDelayRead = false; await new Promise(resolve => { window.fixtureVerseResolveRead = resolve; }); }
    return answer(captured);
  }
  if (config.url === '/rora/main/settings') {
    if (config.method === 'patch') {
      if (window.fixtureSettingsStale) return fail(409, { code: 'settings_changed_reload' });
      if (window.fixtureSettingsDelayPatch) await new Promise(resolve => { window.fixtureSettingsResolvePatch = resolve; });
      Object.assign(window.fixtureSettings.settings[body.section], body.updates);
      return answer(window.fixtureSettings);
    }
    if (window.fixtureSettingsFail) return fail(503, { code: 'fixture_unavailable' });
    const captured = structuredClone(window.fixtureSettings);
    if (window.fixtureSettingsDelayRead) { window.fixtureSettingsDelayRead = false; await new Promise(resolve => { window.fixtureSettingsResolveRead = resolve; }); }
    return answer(captured);
  }
  if (config.method === 'get') return answer({ joined: [], subaccounts: [], metadata: {}, blocked: [], restricted: [], rows: [], verses: [], items: [], providers: { discord: { connected: false } } });
  throw Error(`Unexpected fixture write ${config.url}`);
};
const noop = () => {};
function ChangeProbe() {
  const settings = useMainSettings({ user });
  const verse = useVerseRootSettings();
  const inbox = useMainInbox({ open: true, userId: user.id });
  window.fixtureSettingsHook = settings; window.fixtureVerseHook = verse; window.fixtureInbox = inbox;
  return <pre id="settings-probe">{JSON.stringify({ draft: settings.draftSettings, server: settings.serverSettings, meta: settings.meta, loading: settings.loading, saving: settings.saving, hasDirty: settings.hasDirty })}</pre>;
}
function App() {
  const [account, setAccount] = useState(user.id), [mounted, setMounted] = useState(true);
  window.fixtureUnmount = () => setMounted(false);
  window.fixtureRemount = () => setMounted(true);
  window.fixtureAccount = id => { state.asTeen = null; state.asParent = null; nativeSessionBoundary.reset(id); setAccount(id); };
  return <BrowserRouter><AuthContext.Provider value={{ user, refreshUser: noop, logout: noop }}><MainContext.Provider value={{ user, setVerseSettingsOpen: noop, returnToPreviousMainPage: noop }}><Toaster />{query.has('changes') ? <ChangeProbe /> : null}{mounted ? query.has('settings') ? <SettingsPage /> : <main className="main-shell" style={{ padding: 16, minHeight: '100vh' }}><SettingsParentLink key={account} accountId={account} /></main> : null}</MainContext.Provider></AuthContext.Provider></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<App />);

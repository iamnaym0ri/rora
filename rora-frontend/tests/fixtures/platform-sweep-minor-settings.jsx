/* eslint-disable react-refresh/only-export-components -- Local hook and page fixture. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'react-hot-toast';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import useMainSettings from '../../src/main/settings/hooks/useMainSettings.js';
import useVerseRootSettings from '../../src/main/verseSettings/hooks/useVerseRootSettings.js';
import useMainBaseline from '../../src/main/settings/hooks/useMainSettings.js?sweep-minor-baseline';
import useVerseBaseline from '../../src/main/verseSettings/hooks/useVerseRootSettings.js?sweep-minor-baseline';
import SettingsPage from '../../src/main/settings/SettingsPage.jsx';
import VerseSettingsPage from '../../src/main/verseSettings/VerseSettingsPage.jsx';
import { buildDefaultSettings } from '../../src/main/settings/settingsRegistry.js';
import { buildVerseSystemDefaults } from '../../src/main/verseSettings/verseSettingsRegistry.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/App.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(999);
const query = new URLSearchParams(location.search);
const user = { id: 999, username: 'fixture', name: 'Fixture' };
const minorMode = { active: true, adultDiscovery: false, limits: { 'privacy.directMessagePolicy': ['friends', 'none'], 'verseSystem.data.allowPersonalization': [false], 'verseSystem.data.allowTasteLearning': [false], 'verseSystem.data.allowCooccurrenceLearning': [false] } };
const policy = query.get('policy') || 'minor';
const state = { settings: buildDefaultSettings(user), verseSystem: buildVerseSystemDefaults(), meta: { minorMode: policy === 'adult' ? { active: false, limits: {} } : policy === 'unavailable' ? { active: null, state: 'unavailable' } : minorMode } };
state.settings.privacy.directMessagePolicy = 'friends';
state.settings.privacy.profileVisibility = 'friends';
state.verseSystem.data = { allowPersonalization: false, allowTasteLearning: false, allowCooccurrenceLearning: false };
window.fixtureState = state; window.fixtureCalls = [];
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, csrfPresent: Boolean(config.headers?.get?.('X-CSRF-Token')), credentials: config.withCredentials });
  const answer = data => ({ data: structuredClone(data), status: 200, config, headers: {} });
  const fail = (status, data) => Promise.reject(new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { data, status, config, headers: {} }));
  const verse = config.url === '/rora/main/verses/settings-root';
  const main = config.url === '/rora/main/settings';
  if (config.method === 'get' && (main || verse)) {
    if (window.fixtureReadFailure) return fail(503, { message: 'Fixture read unavailable' });
    return answer(verse ? { verseSystem: state.verseSystem, joinedVerses: [], meta: state.meta } : { settings: state.settings, meta: state.meta });
  }
  if (config.method === 'patch' && (main || verse)) {
    if (window.fixtureRefusal) return fail(window.fixtureRefusal.status || 409, window.fixtureRefusal.data);
    if (verse) for (const [key, updates] of Object.entries(body.verseSystem || {})) Object.assign(state.verseSystem[key], updates);
    else Object.assign(state.settings[body.section], body.updates);
    // The published PATCH contract omits minorMode.
    return answer(verse ? { verseSystem: state.verseSystem, meta: { version: 1 } } : { settings: state.settings, meta: { version: 1 } });
  }
  if (config.method === 'get') return answer({ joined: [], subaccounts: [], metadata: {}, blocked: [], restricted: [], rows: [], verses: [], items: [], providers: { discord: { connected: false } } });
  throw Error(`Unexpected fixture write ${config.method} ${config.url}`);
};
const useSettings = query.has('verse')
  ? (query.has('baseline') ? useVerseBaseline : useVerseRootSettings)
  : (query.has('baseline') ? useMainBaseline : useMainSettings);
function Probe() {
  const settings = useSettings({ user });
  window.fixtureHook = settings;
  return <pre id="probe">{JSON.stringify({ loading: settings.loading, saving: settings.saving, errors: settings.errors, draft: settings.draftSettings || settings.draftVerseSystem, server: settings.serverSettings || settings.serverVerseSystem, meta: settings.meta, hasDirty: settings.hasDirty })}</pre>;
}
const noop = () => {};
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user, refreshUser: noop, logout: noop }}><MainContext.Provider value={{ user, setVerseSettingsOpen: noop, returnToPreviousMainPage: noop }}><Toaster />{query.has('probe') ? <Probe /> : query.has('verse') ? <VerseSettingsPage /> : <SettingsPage />}</MainContext.Provider></AuthContext.Provider></BrowserRouter>);

/* eslint-disable react-refresh/only-export-components -- Isolated actual-component fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import ProfileSection from '../../src/main/sections/ProfileSection.jsx';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import InfoRouteHost from '../../src/pages/legal/InfoRouteHost.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(999);
history.replaceState({ usr: { openProfileEditor: 'fixture' } }, '', location.href);
const state = JSON.parse(sessionStorage.getItem('fixture-profile') || 'null') || { held: [], items: {}, profile: {
  core: { id: 999, userId: 999, username: 'fixture', name: 'Fixture', bio: 'zqxv-canary-hold', profilePicture: '/fixture-shape.png' },
  viewerRelation: 'self', banner: {}, content: { items: [], hasMore: false }, savedContent: { items: [], hasMore: false }, friends: { items: [] },
} };
const persist = () => sessionStorage.setItem('fixture-profile', JSON.stringify(state));
window.fixtureState = state; window.fixtureCalls = []; window.fixtureMode = 'held'; window.fixtureRefreshes = 0;
window.fixtureDecide = status => {
  for (const held of state.held) state.items[held.heldId] = { ...held, state: status, text: undefined, heldFields: [], notApplied: [] };
  if (status === 'released') state.profile.core.bio = 'Reviewed fixture biography';
  state.held = []; persist();
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries([...config.data].map(([k, v]) => [k, v instanceof File ? { name: v.name, size: v.size } : v]))
    : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, params: config.params, csrfPresent: Boolean(config.headers?.get?.('X-CSRF-Token')), credentials: config.withCredentials });
  const answer = (data, status = 200) => ({ data, status, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null, { data: { code }, status, config, headers: {} }));
  if (config.method === 'get') {
    if (config.url === '/rora/main/profile/999') return answer(structuredClone(state.profile));
    if (config.url === '/rora/main/friends') return answer({ friends: [] });
    if (config.url === '/rora/main/verses/metadata') return answer({ metadata: {} });
    if (config.url === '/rora/main/settings/blocks') return answer({ blocks: [] });
    if (config.url === '/rora/main/held-text') {
      if (window.fixtureReadFailure) return fail(window.fixtureReadFailure, 'unavailable');
      const result = answer({ ok: true, items: structuredClone(state.held) });
      return window.fixtureDelayRead ? new Promise(resolve => { window.fixtureFinishRead = () => resolve(result); }) : result;
    }
    if (config.url.startsWith('/rora/main/held-text/')) {
      if (window.fixtureItemFailure) return fail(window.fixtureItemFailure, 'unavailable');
      const item = state.items[config.url.split('/').at(-1)];
      if (!item) return fail(404, 'held_text_not_found');
      const result = answer({ ok: true, item: { ...item, ...(window.fixtureWrongItem ? { heldId: 'wrong' } : {}) } });
      return window.fixtureDelayItem ? new Promise(resolve => { window.fixtureFinishItem = () => resolve(result); }) : result;
    }
  }
  if (config.method === 'post' && config.url === '/rora/main/updateProfile') {
    const finish = () => {
      if (['refused', 'unavailable'].includes(window.fixtureMode)) return fail(window.fixtureMode === 'refused' ? 422 : 503, window.fixtureMode === 'refused' ? 'content_refused' : 'text_screening_unavailable');
      if (window.fixtureMode === 'success') { state.profile.core.profilePicture = body.pfpUrl; persist(); return answer({ ok: true }); }
      const held = { heldId: crypto.randomUUID(), surface: 'main_profile', target: { type: 'profile', id: '999' }, kind: 'create', text: body.bio,
        state: 'held', heldFields: ['bio'], notApplied: ['pfpUrl', 'bannerUrl', 'backgroundUrl'].filter(field => Boolean(body[field])), createdAt: new Date().toISOString() };
      state.held.push(held); state.items[held.heldId] = held; persist();
      const receipt = { ...held, ok: true, code: 'content_held', held: true, message: 'UNTRUSTED COPY', guidelinesPath: 'https://untrusted.invalid' };
      if (window.fixtureMode === 'malformed') receipt.heldFields = [];
      if (window.fixtureMode === 'wrong-profile') receipt.target = { type: 'profile', id: '998' };
      return answer(receipt, 202);
    };
    return window.fixtureDelaySave ? new Promise(resolve => { window.fixtureFinishSave = () => resolve(finish()); }) : finish();
  }
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
const noop = () => {};
function ProfileRoutes({ location }) { return <Routes location={location}><Route path="*" element={<ProfileSection />} /></Routes>; }
function Fixture() {
  const [user, setUser] = useState({ id: 999, username: 'fixture', name: 'Fixture' });
  window.fixtureRetire = () => { nativeSessionBoundary.reset(null); setUser(null); };
  return <BrowserRouter><AuthContext.Provider value={{ user, legalStatus: { acceptedAll: true }, refreshUser: async () => { window.fixtureRefreshes++; return user; } }}>
    <MainContext.Provider value={{ user, setProfileTargetUserId: noop, setProfileShellBackground: noop, setVerseSettingsOpen: noop,
      openProfileForUser: noop, openProfileByUsername: noop, openOwnProfile: noop, clearInboxFocusIntent: noop }}>
      <UserModerationProvider><div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh', overflow: 'auto' }}>
        <InfoRouteHost><ProfileRoutes /></InfoRouteHost>
      </div><AppNoticeHost /></UserModerationProvider>
    </MainContext.Provider></AuthContext.Provider></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);

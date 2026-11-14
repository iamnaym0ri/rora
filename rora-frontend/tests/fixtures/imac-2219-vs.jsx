// Release 2.2.19 (iMac item 19): Verse Settings and Main Settings, the real pages, every API answered here.
// Local development origin only. Query: route (/verse-settings | /settings), owns=0 (a member who owns no Verse),
// backer=1, fail=owned,main,verseSystem,joined (those reads fail until window.fixtureHeal()), personalization=0,
// minor=1 (an account under 18), revoke=fail.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { Toaster } from 'react-hot-toast';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { UserModerationContext } from '../../src/main/moderation/userModerationContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { installTheme } from '../../src/theme/installTheme.js';
import VerseSettingsPage from '../../src/main/verseSettings/VerseSettingsPage.jsx';
import SettingsPage from '../../src/main/settings/SettingsPage.jsx';
import '../../src/index.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/App.css';
import '../../src/main/main.css';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) {
  throw new Error('Verse Settings fixture requires a local development origin');
}

const query = new URLSearchParams(location.search);
const owns = query.get('owns') !== '0';
const failing = new Set(String(query.get('fail') || '').split(',').filter(Boolean));
const user = { id: 501, username: 'fixture_member', name: 'Fixture Member', isBacker: query.get('backer') === '1' };
nativeSessionBoundary.reset(user.id);
installTheme();

const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const state = {
  verseSystem: {
    data: { allowPersonalization: query.get('personalization') !== '0', allowTasteLearning: true, allowCooccurrenceLearning: true },
    recommendations: { enabled: true, explain: true, useTaste: true, useSimilarity: true, useFriendSignals: true, useMomentum: true },
  },
  settings: {
    settings_version: 3,
    appearance: { theme: 'dark' },
    notifications: { verseMembership: true, verseJoinRequests: false },
    platform: { quickSwitchPinnedVerses: [], quickSwitchPinnedVerseIds: [], showFirstSteps: true },
    verses: owns
      ? { defaultVerse: 'aesthetics', defaultVerseId: null, favouriteVerses: ['showcase'], favouriteVerseIds: [42] }
      : { defaultVerse: 'aesthetics', defaultVerseId: null, favouriteVerses: [], favouriteVerseIds: [] },
    intelligence: { recommendVerses: true, explainRecommendations: true },
  },
};
const minorMode = query.get('minor') === '1'
  ? { active: true, limits: { 'verseSystem.data.allowPersonalization': [false], 'verseSystem.data.allowTasteLearning': [false], 'verseSystem.data.allowCooccurrenceLearning': [false] } }
  : { active: false };
if (minorMode.active) Object.assign(state.verseSystem.data, { allowPersonalization: false, allowTasteLearning: false, allowCooccurrenceLearning: false });

// Predefined (Aesthetic) and self-made Verses (Reader, Showcase, Channel Hub, Discovery Loop); 41 and 42 are this member's.
const joined = owns ? [
  { verseKey: 'aesthetics', verseId: 1, subaccountId: 11, slug: 'aesthetics', name: null, isPredefined: true, isDefault: true },
  { verseKey: 'reader', verseId: 41, subaccountId: 12, slug: 'night-shelf', name: 'Night Shelf', isPredefined: false, recipeKey: 'reader' },
  { verseKey: 'showcase', verseId: 42, subaccountId: 13, slug: 'gallery-of-light', name: 'Gallery of Light', isPredefined: false, recipeKey: 'showcase', isFavourite: true },
  { verseKey: 'channel_hub', verseId: 57, subaccountId: 14, slug: 'late-radio', name: 'Late Radio', isPredefined: false, recipeKey: 'channel_hub' },
  { verseKey: 'discovery_loop', verseId: 63, subaccountId: 15, slug: 'weekend-finds', name: 'Weekend Finds and Small Discoveries Worth Keeping', isPredefined: false, recipeKey: 'discovery_loop' },
] : [
  { verseKey: 'aesthetics', verseId: 1, subaccountId: 11, slug: 'aesthetics', name: null, isPredefined: true, isDefault: true },
];
const owned = owns ? [
  { verse_id: 41, slug: 'night-shelf', name: 'Night Shelf', template_key: 'reader', recipe_key: 'reader', visibility: 'public' },
  { verse_id: 42, slug: 'gallery-of-light', name: 'Gallery of Light', template_key: 'showcase', recipe_key: 'showcase', visibility: 'members_only' },
] : [];
const archived = owns ? [{ verse_id: 39, slug: 'old-notebook', name: 'Old Notebook', template_key: 'reader', status: 'archived' }] : [];
const capability = (capabilityId, label, detail) => ({ capabilityId, label, detail });
const catalog = [
  capability('read_config', "Read your Verse's configuration", 'Its settings and layout. Never members’ messages.'),
  capability('read_media', 'See uploaded images', 'Pictures posted in the Verse, to check one that will not load.'),
];
const support = {
  41: {
    grants: [{ grantId: 'g-1', state: 'active', purpose: 'Check why the reading list does not load', capabilities: [catalog[0]], expiresAt: iso(3 * 3600_000 + 60_000), usage: { allowed: 2 } }],
    pendingRequests: [{ requestId: 'r-1', purpose: 'Look at the cover image that shows blank', capabilities: catalog }],
    accessHistory: [{ occurredAt: iso(-3600_000), capability: "Read your Verse's configuration", outcome: 'allowed', purpose: 'Check why the reading list does not load' }],
    capabilityCatalog: catalog,
    durationPresets: [{ seconds: 3600, label: '1 hour' }, { seconds: 14400, label: '4 hours' }, { seconds: 604800, label: '7 days', exceptional: true }],
    posture: { note: 'Every look is recorded and listed here.' },
  },
  42: { grants: [], pendingRequests: [], accessHistory: [], capabilityCatalog: catalog, durationPresets: [], posture: { note: 'Every look is recorded and listed here.' } },
};
const blocks = {
  blocks: [
    { blockedUserId: 77, user: { name: 'An Example Person With A Rather Long Display Name That Has To Wrap', username: 'example_person_with_an_unusually_long_handle' } },
    { blockedUserId: 78, user: { username: 'second_example' } },
  ],
  restricted: [{ blockedUserId: 80, user: { name: 'Restricted Example', username: 'restricted_example' } }],
};

window.fixtureCalls = [];
window.fixtureHeal = () => failing.clear();
window.fixtureBlockRequests = [];

const merge = (base, patch) => {
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch || {})) {
    out[key] = value && typeof value === 'object' && !Array.isArray(value) ? merge(out[key], value) : value;
  }
  return out;
};

axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async (config) => {
  const method = String(config.method || 'get').toLowerCase();
  const url = String(config.url || '');
  const body = typeof config.data === 'string' ? JSON.parse(config.data || '{}') : config.data;
  window.fixtureCalls.push({ method, url, params: config.params || null });
  const answer = (data, status = 200) => ({ data, status, statusText: 'OK', config, headers: {} });
  const fail = (status, data) => Promise.reject(new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { data, status, statusText: 'Error', config, headers: {} }));
  const read = (name, produce) => (failing.has(name) ? fail(503, { message: `The ${name} read is down in this fixture.`, error: `The ${name} read is down in this fixture.` }) : answer(produce()));

  if (method === 'get' && url === '/rora/main/verses/settings-root') {
    return read('verseSystem', () => ({ verseSystem: structuredClone(state.verseSystem), meta: { version: 1, updatedAt: iso(-86400_000), minorMode } }));
  }
  if (method === 'patch' && url === '/rora/main/verses/settings-root') {
    state.verseSystem = merge(state.verseSystem, body.verseSystem);
    return answer({ verseSystem: structuredClone(state.verseSystem), meta: { version: 1, updatedAt: new Date().toISOString() } });
  }
  if (method === 'get' && url === '/rora/main/settings') {
    return read('main', () => ({ settings: structuredClone(state.settings), meta: { source: 'fixture', version: 3, updatedAt: iso(-86400_000), minorMode } }));
  }
  if (method === 'patch' && url === '/rora/main/settings') {
    state.settings = merge(state.settings, { [body.section]: body.updates });
    window.fixtureMainPatches = [...(window.fixtureMainPatches || []), body];
    return answer({ settings: structuredClone(state.settings), meta: { source: 'fixture', version: 3, updatedAt: new Date().toISOString() } });
  }
  if (method === 'get' && url === '/rora/main/verses/joined-list') {
    return read('joined', () => ({ joined: structuredClone(joined), defaultVerse: 'aesthetics', defaultVerseId: null, pinned: [], pinnedVerseIds: [], favourites: state.settings.verses.favouriteVerses, favouriteVerseIds: state.settings.verses.favouriteVerseIds }));
  }
  if (method === 'get' && url === '/rora/main/verses/metadata') {
    return answer({ metadata: { aesthetics: { verseKey: 'aesthetics', displayName: 'Aesthetic Verse' }, reader: { verseKey: 'reader', displayName: 'Reader' }, showcase: { verseKey: 'showcase', displayName: 'Showcase' } } });
  }
  if (method === 'get' && url === '/verses/mine') return read('owned', () => ({ owned: structuredClone(owned) }));
  if (method === 'get' && url === '/verses/archived') return read('owned', () => ({ ok: true, verses: structuredClone(archived) }));
  if (method === 'post' && /^\/verses\/\d+\/(archive|restore)$/.test(url)) {
    return fail(409, { ok: false, code: 'verse_has_live_grant', error: 'Take support access back before archiving this Verse.' });
  }
  const supportMatch = url.match(/^\/verses\/(\d+)\/support$/);
  if (method === 'get' && supportMatch) return answer(structuredClone(support[supportMatch[1]] || support[42]));
  if (method === 'delete' && /^\/verses\/\d+\/support\/grants\//.test(url)) {
    if (query.get('revoke') === 'fail') return fail(409, { message: 'The grant could not be ended just now.' });
    support[41].grants = [];
    return answer({ ok: true });
  }
  if (/\/engagement-settings$/.test(url)) return answer({ commentsMembersOnly: method === 'patch' ? body.commentsMembersOnly === true : false, anonymousAuthor: null });
  if (method === 'get' && url === '/rora/main/cockpit') return answer({ visible: [{ id: 11, verseKey: 'aesthetics', verseId: 1, isBacker: true, showBackerBadge: true }] });
  if (method === 'get' && url === '/rora/main/settings/blocks') return read('blocks', () => structuredClone(blocks));
  if (method === 'delete' && url.startsWith('/rora/main/settings/blocks/')) return answer({ ok: true });
  if (method === 'post' && url === '/rora/main/pullUser') {
    if (String(body?.identifier) === 'new_example') return answer({ fUser: { id: 90, username: 'new_example', name: 'New Example' } });
    return fail(404, { message: 'User Not Found' });
  }
  if (method === 'post' && url === '/rora/main/verses/leave') return answer({ ok: true });
  if (method === 'get' && url === '/rora/main/auth/connect/status') {
    return answer({ providers: { discord: { connected: false }, google: { connected: false } } });
  }
  return answer({});
};

const moderation = {
  available: true,
  openBlock: async (target) => { window.fixtureBlockRequests.push(target); return null; },
  openReport: async () => null,
};
const auth = { user, logout: async () => {}, refreshUser: async () => user };

createRoot(document.getElementById('root')).render(
  <AuthContext.Provider value={auth}>
    <UserModerationContext.Provider value={moderation}>
      <MemoryRouter initialEntries={['/app', query.get('route') || '/verse-settings']} initialIndex={1}>
        <Routes>
          <Route path="/verse-settings" element={<VerseSettingsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<p data-fixture="left" style={{ color: '#fff', padding: 24 }}>Left the settings page.</p>} />
        </Routes>
      </MemoryRouter>
      <Toaster toastOptions={{ duration: 4000 }} />
    </UserModerationContext.Provider>
  </AuthContext.Provider>,
);

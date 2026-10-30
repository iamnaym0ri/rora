/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import useReaderRuntime from '../../src/blocks/features/reader/useReaderRuntime.js';
import baselineRuntime from '../../src/blocks/features/reader/useReaderRuntime.js?sweep-profile-baseline';
import ReaderOverlays from '../../src/blocks/features/reader/parts/ReaderOverlays.jsx';
import { createProfileTransport } from '../../src/blocks/features/channel-hub/profile/profileTransport.js';
import { createProfileTransport as baselineTransport } from '../../src/blocks/features/channel-hub/profile/profileTransport.js?sweep-profile-baseline';
import { createProfileController } from '../../src/blocks/features/channel-hub/profile/profileController.js';
import ChannelHubProfileOverlay from '../../src/blocks/features/channel-hub/profile/ChannelHubProfileOverlay.jsx';
import '../../src/index.css';
import '../../src/verse-reader.css';
import '../../src/verse-reader-ink-archive.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const baseline = new URLSearchParams(location.search).has('baseline');
const useRuntime = baseline ? baselineRuntime : useReaderRuntime;
nativeSessionBoundary.reset(999);
window.fixtureCalls = []; window.fixtureMode = 'refused';
const curator = { subaccountId: '9997', displayName: 'Fixture curator', bio: 'Original biography', links: [], avatar: null, favouriteWorkIds: [] };
const profile = { kind: 'channel_hub.member_profile', version: 1, verseId: 9999, subaccountId: 9997,
  identity: { displayName: 'Fixture member', avatarAvailability: 'absent', bannerAvailability: 'absent' }, content: { bio: 'Original biography' },
  membership: { membershipState: 'active' }, appearance: { appearanceSource: 'recipe_default' },
  viewer: { relationship: 'self', editableFields: ['content.bio'], availableActions: [{ id: 'profile.edit', label: 'Edit profile', severity: 'primary' }] },
  freshness: { generatedAt: '2026-10-30T00:00:00.000Z', profileRevision: 1 } };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body,
    csrf: Boolean(config.headers?.get?.('X-CSRF-Token')), credentials: config.withCredentials });
  const answer = (data, status = 200) => ({ data, status, config, headers: {} });
  const fail = (status, code) => Promise.reject(new axios.AxiosError('Fixture unavailable', 'ERR_BAD_RESPONSE', config, null,
    { data: { code, error: 'untrusted diagnostic', guidelinesPath: 'https://untrusted.invalid' }, status, config, headers: {} }));
  if (config.method === 'get') {
    if (config.url.endsWith('/reader/runtime')) return answer({ runtime: { viewer: curator, capabilities: { canEditCuratorProfile: true }, identity: { curator } } });
    if (config.url.endsWith('/reader/works')) return answer({ works: [], nextCursor: null });
    if (config.url.endsWith('/resources')) return answer({ resources: [], nextCursor: null });
    if (config.url.includes('/channel-hub/profile/')) return answer({ profile });
  }
  if (config.method === 'put' && config.url.endsWith('/curator/favourites')) {
    if (window.fixtureFavouritesFail) return fail(503, 'unavailable');
    return answer({ ok: true, favouriteWorkIds: [] });
  }
  if (config.method === 'patch') {
    const finish = () => {
      if (window.fixtureMode === 'refused') return fail(422, 'content_refused');
      if (window.fixtureMode === 'unavailable') return fail(503, 'text_screening_unavailable');
      if (window.fixtureMode === 'generic') return fail(422, 'unrelated');
      if (window.fixtureMode === 'network') throw Error('Fixture lost acknowledgement');
      if (window.fixtureMode === 'held') return answer({ ok: true, code: 'content_held', held: true }, 202);
      if (window.fixtureMode === 'malformed') return answer({ ok: true });
      if (config.url.endsWith('/curator/me')) return answer({ ok: true, curator: { ...curator, ...body } });
      return answer({ ok: true, replayed: window.fixtureMode === 'replayed', revision: 2,
        profile: { ...profile, content: { bio: body.patch['content.bio'] }, freshness: { ...profile.freshness, profileRevision: 2 } } });
    };
    return window.fixtureDelay ? new Promise((resolve, reject) => { window.fixtureFinish = () => { try { resolve(finish()); } catch (e) { reject(e); } }; }) : finish();
  }
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
function Reader() {
  const model = useRuntime({ verseId: '9999', verseType: 'fixture', manifest: null }); window.fixtureModel = model;
  return <div className="rd rd-ink"><button onClick={model.actions.openCuratorEditor}>Open curator</button>
    <output aria-label="Fixture notice">{model.presentation.notice?.message}</output>
    <ReaderOverlays presentation={model.presentation} actions={model.actions} works={[]} verseTitle="Fixture Reader" /></div>;
}
function Hub() {
  const controller = useMemo(() => createProfileController({ transport: (baseline ? baselineTransport : createProfileTransport)(axios) }), []);
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  window.fixtureController = controller; window.fixtureSnapshot = snapshot;
  useEffect(() => { controller.open({ verseId: 9999, subaccountId: 9997 }); return () => controller.close(); }, [controller]);
  return <ChannelHubProfileOverlay snapshot={snapshot} onClose={() => controller.close()} onAction={() => controller.enterEdit()}
    edit={{ enter: () => controller.enterEdit(), setField: controller.setField, save: () => controller.save(),
      retry: () => controller.save({ retry: true }), keepEditing: controller.keepEditing, resetAll: controller.resetAll }} />;
}
function Fixture() {
  const [account, setAccount] = useState(999);
  window.fixtureRetire = () => { nativeSessionBoundary.reset(null); setAccount(null); };
  return <BrowserRouter><AuthContext.Provider value={{ user: account ? { id: account } : null }}><VerseContext.Provider value={{ verseId: '9999' }}>
    {new URLSearchParams(location.search).get('surface') === 'hub' ? <Hub /> : <Reader />}
  </VerseContext.Provider></AuthContext.Provider></BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<Fixture />);

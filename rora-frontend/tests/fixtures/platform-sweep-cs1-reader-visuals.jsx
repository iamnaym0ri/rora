/* eslint-disable react-refresh/only-export-components -- Isolated synthetic fixture. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import useReaderRuntime from '../../src/blocks/features/reader/useReaderRuntime.js';
import ReaderComposer from '../../src/blocks/features/reader/ReaderComposer.jsx';
import ReaderOverlays from '../../src/blocks/features/reader/parts/ReaderOverlays.jsx';
import CommandPanelDesignSection from '../../src/blocks/features/commandPanelDesignSection.jsx';
import GroupCreateModal from '../../src/main/messages/components/GroupCreateModal.jsx';
import GroupManageModal from '../../src/main/messages/components/GroupManageModal.jsx';
import VerseSettingsBlock from '../../src/blocks/features/settingsBlock.jsx';
import AestheticPhoneSettings from '../../src/verses/aestheticPhone/AestheticPhoneSettings.jsx';
import '../../src/index.css';
import '../../src/verse-reader.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const query = new URLSearchParams(location.search), surface = query.get('surface') || 'reader';
const code = query.get('code') || 'file_too_large_to_check';
const user = { id: 997, username: 'fixture-cs1' };
const identity = { subaccountId: '9977', displayName: 'Fixture', bio: '[sweep-test] original biography', links: [], avatar: null, favouriteWorkIds: [] };
nativeSessionBoundary.reset(user.id);
window.fixtureCalls = []; window.fixtureRecovery = recoveryStore; window.fixtureMode = 'refused';
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = config.data instanceof FormData ? Object.fromEntries([...config.data].map(([key, val]) => [key, val instanceof File ? { name: val.name, size: val.size } : val]))
    : typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ method: config.method, url: config.url, body, csrf: Boolean(config.headers?.get?.('X-CSRF-Token')), credentials: config.withCredentials });
  const answer = (data, status = 200) => ({ data, status, config, headers: {} });
  if (config.method === 'get') {
    if (config.url.endsWith('/reader/runtime')) return answer({ runtime: { viewer: identity, identity: { curator: identity }, capabilities: { canManageWorks: true, canEditCuratorProfile: true } } });
    if (config.url.endsWith('/reader/works')) return answer({ works: [], nextCursor: null });
    if (config.url.endsWith('/resources')) return answer({ resources: [], nextCursor: null, viewer: { canCreate: true, canManage: true } });
    if (config.url.endsWith('/design/visuals')) return answer({ showcase: { heroImageUrl: '/tests/fixtures/cs1-shape.svg', heroImagePosition: '50% 50%' } });
    if (config.url.endsWith('/group')) return answer({ thread: { id: 987, title: 'Canonical group', description: 'Canonical description', viewerRole: 'owner', members: [] } });
    if (config.url === '/verses/settings') return answer({ ok: true, settings: { profile: { username: 'fixture', displayName: 'Fixture', bio: '[sweep-test] original biography', pfp: '', banner: '' } } });
    if (config.url === '/rora/main/held-text') return answer({ ok: true, items: [], nextCursor: null });
  }
  if (['post', 'patch'].includes(config.method)) {
    if (code === 'network_unknown') throw new axios.AxiosError('Fixture lost acknowledgement', 'ERR_NETWORK', config);
    if (window.fixtureMode === 'success' && config.url.endsWith('/resources')) return answer({ resource: { id: 'fixture-resource', title: 'Cleared file', visibility: 'public' } }, 201);
    if (window.fixtureMode === 'success' && config.url.endsWith('/posts/create')) throw new axios.AxiosError('Fixture publication lost acknowledgement', 'ERR_NETWORK', config);
    if (window.fixtureMode === 'success' && config.url.endsWith('/design/visuals')) return answer({ ok: true });
    if (window.fixtureMode === 'success' && config.url.endsWith('/group')) return answer({ threadId: 987, thread: { id: 987, title: body.title, description: body.description, viewerRole: 'owner', members: [] } });
    throw new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { status: code === 'media_upload_transient' ? 503 : 400,
      data: { code, error: 'private scanner response', retryable: true }, config, headers: {} });
  }
  throw Error(`Unexpected fixture request: ${config.method} ${config.url}`);
};
function Reader() {
  const model = useReaderRuntime({ verseId: '9999', verseType: 'fixture', manifest: null }); window.fixtureModel = model;
  const p = model.presentation;
  return <div className="rd rd-ink">
    <button onClick={() => model.actions.beginCompose()}>New work</button>
    <button onClick={model.actions.openCuratorEditor}>Open curator</button>
    {p.compose && <ReaderComposer draft={p.draft} mode={p.compose.mode} busy={p.pending.save} error={p.draftError}
      onChange={model.actions.setDraft} onSubmit={model.actions.saveDraft} onCancel={model.actions.closeCompose} />}
    <ReaderOverlays presentation={p} actions={model.actions} works={[]} verseTitle="Fixture" />
  </div>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user }}>
  <VerseContext.Provider value={{ verseId: '9999', currentUserRole: 'owner', ownerUserId: user.id, userSubAccount: { user_id: user.id, versetype: 'aesthetics' },
    verseRuntime: { userId: user.id, verseId: '9999', verseType: 'aesthetics' }, routeState: { settings: { section: 'profile' } } }}>
    <main style={{ maxWidth: 650, margin: 20 }}>
      {surface === 'generic-settings' ? <VerseSettingsBlock /> : surface === 'phone-settings' ? <AestheticPhoneSettings />
        : surface === 'design' ? <CommandPanelDesignSection /> : surface === 'group-create'
        ? <GroupCreateModal open contacts={[{ id: 998, name: 'Synthetic friend' }]} onCreated={() => { window.fixtureCreated = true; }} />
        : surface === 'group-edit' ? <GroupManageModal open threadId={987} viewerId={997} /> : <Reader />}
    </main>
  </VerseContext.Provider>
</AuthContext.Provider></BrowserRouter>);

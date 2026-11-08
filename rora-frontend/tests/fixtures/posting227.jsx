/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { Toaster } from 'react-hot-toast';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { versePostingJobs } from '../../src/platform/versePostingJobs.js';
import { versePublishedPosts } from '../../src/platform/versePublishedPosts.js';
import VersePostingIsland from '../../src/platform/VersePostingIsland.jsx';
import AestheticPhoneComposer from '../../src/verses/aestheticPhone/AestheticPhoneComposer.jsx';
import AestheticPhonePostFocus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx';
import useAuthoredPosts from '../../src/verses/useAuthoredPosts.js';
import ShowcaseComposer from '../../src/blocks/features/showcase/ShowcaseComposer.jsx';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
nativeSessionBoundary.reset(30);
const fixture = window.fixture = { calls: [], stages: new Map(), creates: [], mode: 'ok', deferUpload: true, deferCreate: true,
  jobs: () => versePostingJobs.snapshot(), drafts: () => recoveryStore.entries(30, ''),
  resetAccount: () => nativeSessionBoundary.reset(28) };
fixture.checkPublished = () => versePublishedPosts.refresh();
fixture.later = state => {
  fixture.laterState = state; sessionStorage.setItem('laterState', state);
  for (const [path, value] of fixture.stages) fixture.stages.set(path, { ...value,
    contract: 'composer-stage-2026-11-01.3', state: 'consumed', consumer: { state: 'post', post: { id: '501', state } } });
  sessionStorage.setItem('consumerFixture', JSON.stringify([...fixture.stages]));
};
const showcase = new URLSearchParams(location.search).has('showcase');
const consumer = new URLSearchParams(location.search).get('consumer');
const lifetime = new URLSearchParams(location.search).has('lifetime');
if ((consumer || lifetime) && sessionStorage.getItem('consumerFixture')) fixture.stages = new Map(JSON.parse(sessionStorage.getItem('consumerFixture')));
if (lifetime) fixture.laterState = sessionStorage.getItem('laterState') || 'posted';
const initialShowcase = { title: '', statement: '', medium: '', year: '', series: '', credits: '', client: '', location: '', dimensions: '', processNote: '', displayOrder: '', resourceIds: [], coverResourceId: null, visibility: 'members' };
const showcaseActions = {
  personaId: 12,
  async stageMedia(file, id, options) {
    fixture.upload = { path: '/verses/1/showcase/media', id, size: file.size };
    options.onUploadProgress({ loaded: 50, total: 100 });
    if (fixture.deferUpload) await new Promise(resolve => { fixture.finishUpload = resolve; });
    if (fixture.mode === 'file-refused') throw Object.assign(Error('private fixture reason'), {
      response: { status: 400, data: { code: 'file_too_large_to_check' } } });
    return { resourceId: 'fixture_resource' };
  },
  async createWork(request) {
    fixture.creates.push(structuredClone(request));
    if (fixture.deferCreate) await new Promise(resolve => { fixture.finishCreate = resolve; });
    if (fixture.mode !== 'ok') throw Object.assign(Error('fixture failure'), {
      response: { status: fixture.mode === 'refused' ? 422 : 503, data: { code: fixture.mode === 'refused' ? 'content_refused' : 'unavailable' } } });
    return { work: { id: 'native_fixture_work', ...request.showcase } };
  },
  async readCreateReceipt() { if (fixture.readUnknown) throw Error('unavailable'); return null; },
  async readRuntime() { return { operations: { keyedCreateReplay: true } }; },
  async checkWorks() { return []; },
};
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  fixture.calls.push({ url: config.url, method: config.method, params: config.params });
  const ok = data => ({ data, status: 200, config, headers: {} });
  if (config.url === '/rora/main/platform/client-errors') return { ...ok({ accepted: true }), status: 202 };
  if (config.url === '/verses/1/showcase/works/native_fixture_work') {
    if (fixture.laterState === 'unavailable') throw Object.assign(Error('not found'), { response: { status: 404 } });
    return ok({ work: { id: 'native_fixture_work', image: { kind: 'unavailable', reason: 'media_held' } } });
  }
  if (config.url.endsWith('/status')) return ok(fixture.readUnknown ? { contract: 'composer-stage-2026-11-01.2', state: 'reserved' }
    : fixture.stages.get(config.url.slice(0, -7)) || { contract: 'composer-stage-2026-11-01.2', state: 'absent' });
  if (/\/uploads\/[^/]+\/\d+$/.test(config.url)) {
    const source = JSON.parse(body.get('source'));
    const bytes = Array.from(new Uint8Array(await body.get('file').arrayBuffer()));
    fixture.upload = { path: config.url, source, bytes };
    config.onUploadProgress?.({ loaded: 50, total: 100 });
    if (fixture.deferUpload) await new Promise(resolve => { fixture.finishUpload = resolve; });
    if (fixture.mode === 'file-refused') throw Object.assign(Error('private fixture reason'), { config,
      response: { status: 400, config, headers: {}, data: { code: 'file_too_large_to_check' } } });
    const value = { contract: 'composer-stage-2026-11-01.2', state: 'stored', media: { slot: Number(config.url.split('/').at(-1)), source }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    fixture.stages.set(config.url, value); return ok(value);
  }
  if (config.url.endsWith('/posts/create')) {
    fixture.creates.push({ fields: [...body], key: config.headers['Idempotency-Key'], params: config.params });
    if (fixture.deferCreate) await new Promise(resolve => { fixture.finishCreate = resolve; });
    if (consumer) {
      const refs = JSON.parse(body.get('meta')).stagedMedia.items;
      refs.forEach((item, index) => {
        const path = `/verses/aesthetic/posts/uploads/${JSON.parse(body.get('meta')).stagedMedia.operationId}/${item.slot}`;
        const previous = fixture.stages.get(path);
        fixture.stages.set(path, { ...(index ? { state: 'published', reconciliationRequired: true } : previous),
          contract: 'composer-stage-2026-11-01.3', consumer: consumer === 'legacy' ? { state: 'unknown' }
            : { state: 'post', post: { id: consumer === 'conflict' && index ? '502' : '501',
              state: ['removed', 'unavailable'].includes(consumer) ? consumer : 'posted' } } });
      });
      if (consumer === 'legacy') for (const [path, value] of fixture.stages) fixture.stages.set(path, { ...value, state: 'published', reconciliationRequired: true });
      sessionStorage.setItem('consumerFixture', JSON.stringify([...fixture.stages]));
      throw Error('lost Create response');
    }
    if (fixture.mode === 'published-lost') for (const key of fixture.stages.keys()) {
      fixture.stages.set(key, { contract: 'composer-stage-2026-11-01.2', state: 'published', reconciliationRequired: true });
    }
    if (fixture.mode !== 'ok') throw Object.assign(Error('fixture failure'), { config,
      response: { status: fixture.mode === 'refused' ? 422 : 503, config, headers: {}, data: { code: fixture.mode === 'refused' ? 'content_refused' : 'attachment_status_required' } } });
    if (lifetime) fixture.later('posted');
    return ok({ postId: 501 });
  }
  if (config.url === '/verses/feed/item') return ok({ post: { id: 501, caption: 'Shapes #fixture', media: [], verse_subaccount_id: 12, author: { id: 12, name: 'Fixture' } }, related: [] });
  if (config.url === '/verses/feed/event') return ok({ ok: true });
  if (config.url === '/verses/boards') return ok({ boards: [] });
  if (config.url === '/verses/boards/my-saves') return ok({ boardIds: [] });
  throw Error(`Unexpected fixture request ${config.url}`);
};
function Fixture() {
  const navigate = useNavigate(), route = useLocation();
  const [focus, setFocus] = useState(null);
  const posts = useAuthoredPosts({ account: 30, verseId: 1, persona: 12 }, []);
  useEffect(() => showcase ? versePublishedPosts.watch({ account: 30, verseId: 1, persona: 12, kind: 'showcase' }) : undefined, []);
  const ctx = { verseRuntime: { userId: 30, verseId: 1, verseType: 'aesthetics', subaccountId: 12 },
    userSubAccount: { id: 12, username: 'fixture', profiledata: { displayName: 'Fixture' } },
    routeState: {}, setRouteState: () => {}, emitIntent: intent => {
      if (intent.type === 'POST_CREATED') navigate('/feed');
      if (intent.type === 'CLOSE_POST_FOCUS') navigate('/feed');
    } };
  fixture.route = route.pathname;
  return <AuthContext.Provider value={{ user: { id: 30 } }}><VerseContext.Provider value={ctx}>
    <VersePostingIsland /><Toaster />
    <button onClick={() => navigate('/elsewhere')}>Navigate elsewhere</button>
    <button onClick={() => navigate('/compose')}>Reopen composer</button>
    <output data-testid="route">{route.pathname}</output>
    <div className="rora-verse-runtime is-phone" data-archetype="aesthetic">
      {route.pathname === '/compose' ? showcase ? <ShowcaseComposer verseId={1} draft={initialShowcase}
        actions={showcaseActions} newIdempotencyKey={() => crypto.randomUUID()} onCancel={() => navigate('/feed')} /> : <AestheticPhoneComposer /> : route.pathname === '/focus' ?
        <AestheticPhonePostFocus postId={focus.id} initialPost={focus} /> : <div data-testid="author-posts">{posts.map(post =>
          <button key={post.id} data-post-id={post.id} onClick={() => { setFocus(post); navigate('/focus'); }}>{post.caption || 'Post'}</button>)}</div>}
    </div>
  </VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter initialEntries={['/compose']}><Fixture /></MemoryRouter>);

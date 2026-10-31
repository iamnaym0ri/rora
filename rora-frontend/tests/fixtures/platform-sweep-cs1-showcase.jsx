/* eslint-disable react-refresh/only-export-components -- Isolated local synthetic-account fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import ShowcaseComposer from '../../src/blocks/features/showcase/ShowcaseComposer.jsx';
import useShowcaseRuntime from '../../src/blocks/features/showcase/useShowcaseRuntime.js';
import { draftForWork } from '../../src/blocks/features/showcase/showcaseRuntimeModel.js';
import '../../src/index.css';
import '../../src/verse.css';
import '../../src/verse-showcase.css';
import '../../src/verse-showcase-phone.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const account = 999;
const edit = new URLSearchParams(location.search).has('edit');
const seed = edit ? { id: '123', updatedAt: '2026-10-30T00:00:00Z', title: '[sweep-test] existing', coverResourceId: 'old-resource' } : null;
const key = `draft:showcase:1:999:${seed?.id || 'new'}`;
nativeSessionBoundary.reset(account);
window.fixtureStore = recoveryStore; window.fixtureDraft = () => recoveryStore.get(account, key);
window.fixtureCalls = []; window.fixtureSaved = null;
recoveryStore.put(account, 'unrelated', { text: 'preserve' });
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const body = config.data;
  const answer = data => ({ status: 200, data, config, headers: {} });
  const fail = ({ status = 400, code, reason }) => { throw new axios.AxiosError('Transport detail must not be shown', 'ERR_BAD_RESPONSE', config, null,
    { status, data: { code, reason, error: 'Provider detail must not be shown' }, config, headers: {} }); };
  if (config.url === '/verses/999/showcase/runtime') return answer({ runtime: { summary: {}, capabilities: {} } });
  if (config.url === '/verses/999/showcase/works' && config.method === 'get') return answer({ works: [] });
  if (config.url === '/verses/999/showcase/media' && config.method === 'post') {
    window.fixtureCalls.push({ kind: 'upload', id: body.get('idempotencyKey'), filename: body.get('file').name, size: body.get('file').size,
      localOutcome: config.roraLocalShowcaseOutcome, pending: window.fixtureDraft()?.uploadAttempt });
    if (window.fixtureDelay) await new Promise(resolve => { window.fixtureRelease = resolve; });
    if (window.fixtureStageFailure) return fail(window.fixtureStageFailure);
    return answer({ media: { resourceId: 'clean-resource' } });
  }
  if (config.url.startsWith('/verses/999/showcase/media/uploads/') && config.method === 'get') {
    const uploadId = config.url.split('/').at(-1); window.fixtureCalls.push({ kind: 'status', uploadId });
    if (!window.fixtureUploadStatus) return fail({ status: 503, code: 'media_upload_transient' });
    return answer({ ok: true, uploadId, ...window.fixtureUploadStatus });
  }
  throw Error('Unexpected fixture API request');
};
const save = async request => {
  window.fixtureCalls.push({ kind: 'save', request });
  if (window.fixtureSaveUnknown) throw Error('Lost publication response');
  return { work: { id: 'fixture-work' }, review: { status: 'in_review' } };
};
function Fixture() {
  const [open, setOpen] = useState(true);
  const runtime = useShowcaseRuntime({ verseId: 999 });
  const actions = { stageMedia: runtime.actions.stageMedia, readUpload: runtime.actions.readUpload,
    createWork: save, editWork: save,
    discardMedia: async () => { throw Error('Unexpected image removal'); },
    readCreateReceipt: async () => { window.fixtureCalls.push({ kind: 'work-status' }); return null; },
    readRuntime: async () => ({ operations: { keyedCreateReplay: false } }), checkWorks: async () => [] };
  return <section className="sw sw-phone" style={{ minHeight: '100dvh', padding: 16 }}>
    <button onClick={() => setOpen(v => !v)}>{open ? 'Fixture leave editor' : 'Fixture reopen editor'}</button>
    {open ? <ShowcaseComposer verseId={999} mode={edit ? 'edit' : 'create'} seedWork={seed} draft={draftForWork(seed)} actions={actions}
      newIdempotencyKey={() => crypto.randomUUID()} onCancel={() => setOpen(false)} onSaved={(work, outcome) => { window.fixtureSaved = { work, outcome }; setOpen(false); }} /> : <p>Fixture wall</p>}
  </section>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: account } }}><Fixture /></AuthContext.Provider></BrowserRouter>);

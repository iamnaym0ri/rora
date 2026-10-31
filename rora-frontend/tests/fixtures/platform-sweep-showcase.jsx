// Development-only entry. No production component imports this fixture.
/* eslint-disable react-refresh/only-export-components -- Standalone local fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import useShowcaseRuntime from '../../src/blocks/features/showcase/useShowcaseRuntime.js';
import ShowcaseComposer from '../../src/blocks/features/showcase/ShowcaseComposer.jsx';
import { draftForWork } from '../../src/blocks/features/showcase/showcaseRuntimeModel.js';
import { AuthContext } from '../../src/authContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { dismissNativeTop } from '../../src/platform/backStack.js';
import '../../src/index.css';
import '../../src/verse.css';
import '../../src/verse-showcase.css';
import '../../src/verse-showcase-phone.css';

if (!import.meta.env.DEV || !['localhost', '127.0.0.1'].includes(location.hostname)) throw Error('Local fixture only');
const account = 999, key = 'draft:showcase:1:999:new';
nativeSessionBoundary.reset(account);
const mode = new URLSearchParams(location.search).get('case') || 'fresh';
const initial = { draft: { ...draftForWork(null), title: '[sweep-test] retained fixture' },
  uploadId: 'fixture-upload', attemptId: 'fixture-save', missingFile: 'shapes.png' };
const cases = {
  legacy: initial,
  staged: { ...initial, uploadState: 'staged', stagedMedia: { resourceId: 'fixture-resource' } },
  replaceLate: { ...initial, uploadState: 'staged', stagedMedia: { resourceId: 'fixture-resource' } },
  discardLost: { ...initial, uploadState: 'staged', stagedMedia: { resourceId: 'fixture-resource' } },
  saveUnknown: { ...initial, stagedMedia: { resourceId: 'fixture-resource' }, attempt: {
    kind: 'create', request: { idempotencyKey: 'fixture-save', showcase: { title: initial.draft.title } } } },
};
for (const name of ['statusAbsent','statusInFlight','statusStaged','statusBound','statusError','statusMismatch','statusRetryUnknown','statusLate','statusExpiredPending','statusExpiredComplete','statusRetryRecovered']) cases[name] = initial;
for (const name of ['statusDiscarded','statusRetry','statusStagedRemoval']) cases[name] = { ...initial, uploadState: 'staged', stagedMedia: { resourceId: 'fixture-resource' }, discardAttempt: { resourceId: 'fixture-resource', state: 'pending', intent: 'discard' } };
if (cases[mode] && !recoveryStore.get(account, key)) recoveryStore.put(account, key, cases[mode]);
recoveryStore.put(account, 'unrelated', { text: 'preserve' });
window.fixtureCalls = [];
window.fixtureDraft = () => recoveryStore.get(account, key);
window.fixtureNativeBack = dismissNativeTop;
let release;
const gate = new Promise(resolve => { release = resolve; });
window.fixtureReleaseUpload = release;
const statusByCase = {
  statusAbsent: { state: 'absent' }, statusInFlight: { state: 'in_flight' },
  statusStaged: { state: 'staged', review: 'pending', media: { resourceId: 'fixture-resource', renditionKey: 'work.main' } },
  statusBound: { state: 'bound' }, statusMismatch: { state: 'absent', uploadId: 'different-upload' },
  statusDiscarded: { state: 'discarded', cleanupStatus: 'complete' },
  statusRetry: { state: 'discarded', cleanupStatus: 'retry_required', media: { resourceId: 'fixture-resource' } },
  statusRetryRecovered: { state: 'discarded', cleanupStatus: 'retry_required', media: { resourceId: 'fixture-resource' } },
  statusExpiredPending: { state: 'expired', cleanupStatus: 'pending' },
  statusExpiredComplete: { state: 'expired', cleanupStatus: 'complete' },
  statusRetryUnknown: { state: 'discarded', cleanupStatus: 'retry_required' },
  statusStagedRemoval: { state: 'staged', review: 'clear', media: { resourceId: 'fixture-resource', renditionKey: 'work.main' } },
  statusLate: { state: 'staged', review: 'clear', media: { resourceId: 'fixture-resource', renditionKey: 'work.main' } },
};
axios.get = async (url, config) => {
  if (url === '/verses/999/showcase/runtime') return { data: { runtime: { summary: {}, capabilities: {} } } };
  if (url === '/verses/999/showcase/works') return { data: { works: [] } };
  const match = /^\/verses\/999\/showcase\/media\/uploads\/([A-Za-z0-9_-]+)$/.exec(url);
  if (!match) throw Error('Unexpected fixture read');
  window.fixtureCalls.push({ action: 'status', id: match[1], url, localOutcome: config?.roraLocalShowcaseOutcome });
  if (mode === 'statusLate') await gate;
  if (!statusByCase[mode] || mode === 'statusError') throw Object.assign(Error('Fixture status unavailable'), { response: { status: 503 } });
  return { data: { ok: true, uploadId: match[1], ...statusByCase[mode] } };
};
for (const method of ['post','put','patch','delete']) axios[method] = async () => { throw Error('Unexpected fixture API mutation'); };
const actions = {
  stageMedia: async (file, id) => {
    window.fixtureCalls.push({ action: 'upload', id, size: file.size });
    if (mode === 'uploadLost') throw Error('Mocked lost upload response');
    if (mode === 'late') await gate;
    return { resourceId: 'fixture-resource' };
  },
  discardMedia: async id => {
    window.fixtureCalls.push({ action: 'discard', id });
    if (mode === 'discardLost') throw Error('Mocked lost discard response');
    if (mode === 'replaceLate') await gate;
    return { discarded: true, cleanupStatus: 'complete' };
  },
  createWork: async request => { window.fixtureCalls.push({ action: 'create', request }); throw Error('Mocked lost save response'); },
  readCreateReceipt: async () => null,
  readRuntime: async () => ({ operations: { keyedCreateReplay: false } }),
  checkWorks: async () => [],
};
function Fixture() {
  const [open, setOpen] = useState(true);
  const runtime = useShowcaseRuntime({ verseId: 999 });
  return (
    <section className="sw sw-phone" style={{ minHeight: '100dvh', padding: 16 }}>
      <button onClick={() => setOpen(value => !value)}>{open ? 'Fixture leave editor' : 'Fixture reopen editor'}</button>
      {open ? <ShowcaseComposer verseId={999} draft={draftForWork(null)} actions={{ ...actions, ...(mode.startsWith('status') ? { readUpload: runtime.actions.readUpload } : {}) }}
        newIdempotencyKey={() => crypto.randomUUID()} onCancel={() => setOpen(false)} /> : <p>Fixture wall</p>}
    </section>
  );
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: account } }}><Fixture /></AuthContext.Provider></BrowserRouter>);

// Development-only entry. No production component imports this fixture.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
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
if (cases[mode] && !recoveryStore.get(account, key)) recoveryStore.put(account, key, cases[mode]);
recoveryStore.put(account, 'unrelated', { text: 'preserve' });
window.fixtureCalls = [];
window.fixtureDraft = () => recoveryStore.get(account, key);
window.fixtureNativeBack = dismissNativeTop;
let release;
const gate = new Promise(resolve => { release = resolve; });
window.fixtureReleaseUpload = release;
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
    return { discarded: true, cleanupStatus: 'queued' };
  },
  createWork: async request => { window.fixtureCalls.push({ action: 'create', request }); throw Error('Mocked lost save response'); },
  readCreateReceipt: async () => null,
  readRuntime: async () => ({ operations: { keyedCreateReplay: false } }),
  checkWorks: async () => [],
};
function Fixture() {
  const [open, setOpen] = useState(true);
  return <AuthContext.Provider value={{ user: { id: account } }}>
    <section className="sw sw-phone" style={{ minHeight: '100dvh', padding: 16 }}>
      <button onClick={() => setOpen(value => !value)}>{open ? 'Fixture leave editor' : 'Fixture reopen editor'}</button>
      {open ? <ShowcaseComposer verseId={999} draft={draftForWork(null)} actions={actions}
        newIdempotencyKey={() => crypto.randomUUID()} onCancel={() => setOpen(false)} /> : <p>Fixture wall</p>}
    </section>
  </AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);

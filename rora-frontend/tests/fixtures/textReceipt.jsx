import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import useComposerStages from '../../src/platform/useComposerStages.js';
import ComposerRecoveryExit from '../../src/platform/ComposerRecoveryExit.jsx';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { authoredPosts } from '../../src/verses/authoredPosts.js';
import useAuthoredPosts from '../../src/verses/useAuthoredPosts.js';
import VersePostNotice from '../../src/verses/VersePostNotice.jsx';
import { postMediaView } from '../../src/main/contracts/postAdmission.js';
import { fixture } from './textReceiptHttp.mjs';
nativeSessionBoundary.reset(7);
const target = { kind: 'verse_post', verseId: 1, verseType: 'aesthetics' }, files = [];
const scope = { account: 7, verseId: 1, persona: 10 };
window.receiptFixture = { fixture, row: () => recoveryStore.get(7, 'composer-stage:fixture-text'),
  posts: () => authoredPosts.read(scope), depart: () => nativeSessionBoundary.reset(null) };
export function Composer({ onFinish, onPosted }) {
  const [draft, setDraft] = useState(() => localStorage.getItem('receipt-draft') || 'original');
  const [busy, setBusy] = useState(false);
  const update = value => { setDraft(value); localStorage.setItem('receipt-draft', value); };
  const stages = useComposerStages({ scope: 'fixture-text', target, files, draftSnapshot: draft, onRecovered: () => update('') });
  const submit = async () => {
    setBusy(true);
    try { const form = new FormData(); form.set('meta', JSON.stringify({ verseType: 'aesthetics', verseId: 1, caption: draft }));
      const result = await stages.post('/verses/aesthetic/posts/create', form, {}, onPosted ? { persona: 10, onPosted } : undefined); if (result) onFinish(result.data); }
    catch { /* recovery is inline, without transport details */ } finally { setBusy(false); }
  };
  return <section><label>Draft<input value={draft} onChange={e => update(e.target.value)} /></label>
    <button disabled={busy || !!stages.recovery} onClick={submit}>Post</button>
    {stages.recovery ? <div role="status"><p>{stages.recovery}</p><button disabled={busy} onClick={async () => {
      const result = await stages.check(); if (result) onFinish(result.data);
    }}>Check again</button></div> : null}
    <ComposerRecoveryExit stages={stages} disabled={busy} />
  </section>;
}
export function App() {
  const [mounted, setMounted] = useState(true), [done, setDone] = useState(null);
  const authorMode = new URLSearchParams(location.search).has('author');
  const own = useAuthoredPosts(scope, []);
  return <main><h1>Isolated text receipt fixture</h1><button onClick={() => setMounted(v => !v)}>{mounted ? 'Close composer' : 'Open composer'}</button>
    {mounted ? <Composer onFinish={setDone} onPosted={authorMode ? () => setMounted(false) : null} /> : null}
    {authorMode ? own.map(post => <article aria-label="Author post" key={post.id} data-post-id={post.id}>
      {postMediaView(post).removed ? <VersePostNotice post={post} /> : <p>{post.caption}</p>}
    </article>) : null}
    {done ? <output aria-label="Published post">Post {done.postId}</output> : null}
  </main>;
}
createRoot(document.getElementById('root')).render(<App />);

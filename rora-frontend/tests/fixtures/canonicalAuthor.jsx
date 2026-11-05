import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import Verse from '../../src/Verse.jsx';
import { VerseContext } from '../../src/verseContext.js';
import { AuthContext } from '../../src/authContext.js';
import { authoredPosts } from '../../src/verses/authoredPosts.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { fixture } from './canonicalAuthorHttp.mjs';

nativeSessionBoundary.reset(7);
const predefined = new URLSearchParams(location.search).has('predefined');
const slug = predefined ? 'aesthetics' : 'grunge-v';
fixture.verseId = predefined ? 1 : 138;
fixture.verseType = predefined ? 'aesthetics' : 'self_verse';
function App() {
  const [routeState, setRouteState] = useState({});
  const [profile, setProfile] = useState('aestheticProfile');
  const [persona, setPersona] = useState(71);
  const [account, setAccount] = useState(7);
  const sub = { id: 71, user_id: 7, versetype: fixture.verseType, profiledata: { username: 'fixture', displayName: 'Fixture' } };
  const runtime = { userId: account, verseId: fixture.verseId, verseType: fixture.verseType, subaccountId: 71, subaccount: sub, mode: predefined ? 'predefined' : 'self-verse' };
  const scope = { account: 7, verseId: fixture.verseId, persona: 71 };
  const emitIntent = intent => {
    if (intent.type === 'OPEN_POST_MODAL') setRouteState(s => ({ ...s, overlayOverride: { type: 'postCuration',
      shell: { width: '860px', maxHeight: '90vh' }, props: { verseId: slug, behavior: { verseType: 'aesthetic_club', createEndpoint: '/verses/aesthetic/posts/create' } } } }));
    if (intent.type === 'CLOSE_OVERLAY' || intent.type === 'POST_CREATED') setRouteState(s => ({ ...s, overlayOverride: null, boardMutationNonce: (s.boardMutationNonce || 0) + 1 }));
  };
  window.canonicalFixture = { fixture, open: () => emitIntent({ type: 'OPEN_POST_MODAL' }),
    posts: () => authoredPosts.read(scope), row: () => recoveryStore.get(7, `composer-stage:rora:aesthetics:postDraft:${fixture.verseId}`),
    view: name => setProfile(name), other: () => setPersona(99), self: () => setPersona(71),
    verse: id => { fixture.verseId = id; setRouteState(s => ({...s, boardMutationNonce:(s.boardMutationNonce || 0) + 1})); },
    rows: rows => { fixture.rows = rows; setRouteState(s => ({...s, boardMutationNonce:(s.boardMutationNonce || 0) + 1})); },
    depart: () => { nativeSessionBoundary.reset(null); setAccount(null); },
    remove: () => { const post = authoredPosts.read(scope)[0]; if (post) authoredPosts.refuse(scope, post.composerOperationId); },
    forget: () => { for (const post of authoredPosts.read(scope)) authoredPosts.forget(scope, post.id); },
    media: () => authoredPosts.remember(scope, { id: 'local:media', caption: '[sweep-test] image', media: [{ url: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="2" height="2"%3E%3Crect width="2" height="2" fill="red"/%3E%3C/svg%3E', kind: 'image' }] }),
  };
  const value = { verseId: fixture.verseId, userId: account, userSubAccount: sub, verseRuntime: runtime,
    verseManifest: { kind: predefined ? 'predefined' : 'self-verse', verseType: fixture.verseType, recipe: { key: 'aesthetic_club' } },
    rawPayload: {}, routeState, emitIntent, verseSettings: {}, refreshRecipeState() {} };
  return <MemoryRouter><AuthContext.Provider value={{ user: { id: account, username: 'fixture' } }}>
    <VerseContext.Provider value={value}><Verse payload={{ id: slug, layout: { type: 'freeform' }, regions: { center: {} },
      features: [{ type: profile, region: 'center', props: { verseId: slug, subAccId: persona, ui: { showExpand: false } } }] }} /></VerseContext.Provider>
  </AuthContext.Provider></MemoryRouter>;
}
createRoot(document.getElementById('root')).render(<App />);

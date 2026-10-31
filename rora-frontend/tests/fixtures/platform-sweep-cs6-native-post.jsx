/* eslint-disable react-refresh/only-export-components -- Isolated production-component fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import PhoneFeed from '../../src/verses/aestheticPhone/AestheticPhoneFeed.jsx';
import PhoneFocus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx';
import FeedBlock from '../../src/blocks/features/feedBlock.jsx';
import PostFocusBlock from '../../src/blocks/features/grunge/postFocusBlock.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
import '../../src/verse.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const query = new URLSearchParams(location.search), surface = query.get('surface') || 'phone-feed';
const video = query.has('video'), family = query.get('family') || (video ? 'video_long' : 'image_dominant');
const seed = query.has('seed'), user = { id: 999 }, noop = () => {};
nativeSessionBoundary.reset(999);
window.fixtureCalls = []; window.fixtureIntents = []; window.fixtureStore = recoveryStore;
recoveryStore.put(999, 'unrelated-native-post', { text: 'keep' });
axios.defaults.baseURL = location.origin;
const localFetch = window.fetch.bind(window);
window.fetch = (input, options) => String(input).endsWith('/rora/main/csrf')
  ? Promise.resolve(new Response(JSON.stringify({ csrfToken: 'fixture-only' }), { headers: { 'Content-Type': 'application/json' } })) : localFetch(input, options);
const checking = { moderationState: 'soft_hidden', viewerVisibility: 'under_review_notice', review: { stage: 'automated' }, admission: { state: 'checking' } };
function rowFor(phase, version = 1) {
  const moderation = phase === 'checking' ? checking : phase === 'human' ? { ...checking, review: { stage: 'human' }, admission: { state: 'awaiting_review' } }
    : phase === 'legacy' ? { ...checking, review: null } : phase === 'quarantined' ? { ...checking, moderationState: 'quarantined' }
      : phase.startsWith('removed') ? { ...checking, viewerVisibility: 'removed_notice', admission: { state: 'refused' }, removalReasonCode: phase === 'removed-l2' ? 'adult_policy_violation' : 'child_safety_match' } : null;
  const url = `${location.origin}/__native-post-media__?version=${version}`;
  return { id: seed ? 'seed:720eb8e3-f013-4000-a128-eaa360026805' : 99,
    ...(seed ? { seedAssetId: '720eb8e3-f013-4000-a128-eaa360026805', contentOrigin: 'editorial_seed' } : {}),
    _moderation: moderation, text: `[sweep-test] visible caption ${version}`, text_content: `[sweep-test] visible caption ${version}`,
    author: { id: 9001, username: 'fixture', name: 'Fixture', displayName: 'Fixture' }, verse_subaccount_id: 9001, isOwner: true,
    media: family === 'text_only' ? [] : [{ url, type: video ? 'video' : 'image' }], coverUrl: family === 'text_only' ? null : url,
    mediaType: video ? 'video' : 'image', contentFamily: family, postType: 'image', likeCount: 0, commentCount: 0 };
}
window.fixtureRow = rowFor('checking');
axios.defaults.adapter = async config => {
  window.fixtureCalls.push({ method: config.method, url: config.url });
  const answer = data => ({ data, status: 200, headers: {}, config });
  if (config.method === 'get') {
    if (config.url.endsWith('/feed/item')) return answer({ post: window.fixtureRow, related: [] });
    if (config.url.endsWith('/feed')) return answer({ items: [window.fixtureRow], nextCursor: null });
    if (config.url.endsWith('/comments')) return answer({ comments: [] });
    if (config.url.endsWith('/held-text')) return answer({ items: [], nextCursor: null });
    if (config.url.endsWith('/boards')) return answer({ boards: [] });
    if (config.url.endsWith('/my-saves')) return answer({ items: [], boardIds: [] });
  }
  if (config.method === 'post' && /\/feed\/(seed-event|event)$/.test(config.url)) return answer({ ok: true });
  throw Error(`Unexpected fixture API ${config.method} ${config.url}`);
};
const behavior = { verseType: 'aesthetics', autoFetch: true };
function Fixture() {
  const [row, setRow] = useState(window.fixtureRow), [routeState, setRouteState] = useState({}), [open, setOpen] = useState(true);
  window.fixturePhase = (phase, version) => { window.fixtureRow = rowFor(phase, version); setRow(window.fixtureRow); setRouteState(s => ({ ...s, feedNonce: (s.feedNonce || 0) + 1 })); };
  const emitIntent = intent => { window.fixtureIntents.push(intent); if (intent.type === 'CLOSE_POST_FOCUS') setOpen(false); };
  const ctx = { verseId: 81, verseType: 'aesthetics', verseName: 'Fixture Verse', routeState, setRouteState, emitIntent,
    userSubAccount: { id: 9001, username: 'fixture' }, verseSettings: {}, isAestheticTablet: surface === 'tablet-focus',
    verseRuntime: { verseId: 81, verseType: 'aesthetics', subaccountId: 9001, userId: 999 } };
  let content = surface === 'phone-feed' ? <PhoneFeed onOpenExplore={noop} />
    : surface === 'phone-focus' ? <PhoneFocus postId={row.id} initialPost={row} />
      : surface.endsWith('focus') ? <PostFocusBlock data={{ postId: row.id, post: row }} behavior={behavior} />
        : <FeedBlock data={{ items: [row] }} behavior={behavior} interaction={{ onLongPress: () => window.fixtureIntents.push({ type: "LONG_PRESS" }) }} />;
  if (!open) content = <p>Fixture closed</p>;
  return <VerseContext.Provider value={ctx}>
    <div className={`rora-verse-runtime ${surface.startsWith('phone') ? 'is-phone' : ''}`} data-archetype="aesthetic" style={{ minHeight: 700, color: '#ede3cf', background: '#282e29' }}>{content}</div>
  </VerseContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user }}><Fixture /></AuthContext.Provider></BrowserRouter>);

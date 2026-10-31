/* eslint-disable react-refresh/only-export-components -- Isolated production-component fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import JoinedFeedPost from '../../src/main/feed/JoinedFeedPost.jsx';
import PostOpenView, { postOpenState } from '../../src/main/feed/PostOpenView.jsx';
import SavedContentFocusOverlay from '../../src/main/profileLibrary/SavedContentFocusOverlay.jsx';
import ProfileVerseLibrary from '../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import { GenericMediaCard } from '../../src/main/components/renderers/RendererFamilies.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/main/main.css';
import '../../src/main/mainShell.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const query = new URLSearchParams(location.search), surface = query.get('surface') || 'tile';
const recipe = query.get('recipe') || '', video = query.get('video') === 'true';
const user = { id: 999 }, noop = () => {};
document.documentElement.dataset.roraTheme = 'dark';
document.getElementById('root').classList.toggle('is-phone', window.innerWidth < 768);
nativeSessionBoundary.reset(user.id);
window.fixtureCalls = []; window.fixtureStore = recoveryStore;
recoveryStore.put(999, 'unrelated-post-view', { text: 'keep' });
axios.defaults.baseURL = location.origin;
const localFetch = window.fetch.bind(window);
window.fetch = (input, options) => String(input).endsWith('/rora/main/csrf')
  ? Promise.resolve(new Response(JSON.stringify({ csrfToken: 'fixture-only' }), { headers: { 'Content-Type': 'application/json' } })) : localFetch(input, options);
axios.defaults.adapter = async config => {
  window.fixtureCalls.push({ method: config.method, url: config.url });
  if (config.method === 'get' && config.url.endsWith('/interactions')) return { data: { comments: [] }, status: 200, headers: {}, config };
  throw Error(`Unexpected fixture API ${config.method} ${config.url}`);
};
const checking = { moderationState: 'soft_hidden', viewerVisibility: 'under_review_notice', review: { stage: 'automated' }, admission: { state: 'checking' } };
function packetFor(phase, version = 1) {
  const moderation = phase === 'checking' ? checking : phase === 'human' ? { ...checking, review: { stage: 'human' }, admission: { state: 'awaiting_review' } }
    : phase === 'legacy' ? { ...checking, review: null } : phase === 'quarantined' ? { ...checking, moderationState: 'quarantined' }
      : phase.startsWith('removed') ? { ...checking, viewerVisibility: 'removed_notice', admission: { state: 'refused' }, removalReasonCode: phase === 'removed-l2' ? 'adult_policy_violation' : 'child_safety_match' } : null;
  const media = [{ url: `${location.origin}/__post-fixture-media__?version=${version}`, kind: video ? 'video' : 'image', width: 320, height: 200 }];
  return { packetId: 'fixture-post-99', packetType: 'media', renderVariant: 'standard', moderation,
    verse: { verseKey: recipe || 'tech', verseName: 'Fixture Verse', recipeKey: recipe || null },
    content: { contentId: '99', contentType: 'post', authorUserId: 999, authorUsername: 'fixture', verseType: 'tech' },
    meta: { authorUserId: 999, createdAt: '2026-10-31T14:00:00Z' },
    payload: { text: `[sweep-test] visible caption ${version}`, media, mediaPresentation: { contentKind: 'image', mediaItems: media }, stats: { likeCount: 0 }, actions: [],
      extra: { recipeContent: { title: `[sweep-test] work ${version}`, statement: `[sweep-test] statement ${version}` } } } };
}
const initial = packetFor('checking');
function Fixture() {
  const [packet, setPacket] = useState(initial), [open, setOpen] = useState(true);
  window.fixturePhase = (phase, version) => setPacket(packetFor(phase, version));
  window.fixturePacket = packet;
  const actions = { onClose: () => setOpen(false), onToggleLike: noop, onComment: noop, onSave: noop, onShare: noop, onEnterVerse: noop, onOpenOverlay: noop, onOpenAuthorProfile: noop };
  const item = { id: 99, contentId: 99, contentType: 'post', titleSnapshot: '[sweep-test] old saved title', mediaSnapshot: { packet }, sourceVerseKey: 'tech' };
  if (!open) return <p>Fixture closed</p>;
  if (surface === 'open') return <PostOpenView state={postOpenState(initial)} packet={packet} {...actions} />;
  if (surface === 'saved-open') return <SavedContentFocusOverlay packet={packet} item={item} isOwner viewer={user} onPacketChange={setPacket} onClose={actions.onClose} />;
  if (surface === 'saved') return <ProfileVerseLibrary mode="saved" savedItems={[item]} owner={{ userId: 999 }} viewer={user} />;
  if (surface === 'generic') return <GenericMediaCard packet={packet} {...actions} />;
  return <JoinedFeedPost packet={packet} viewerUserId={999} {...actions} />;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user }}><MainContext.Provider value={{ user, openProfileByUsername: noop, openProfileForUser: noop }}>
  <main style={{ maxWidth: 700, margin: 'auto', padding: 12 }}><Fixture /></main>
</MainContext.Provider></AuthContext.Provider></BrowserRouter>);

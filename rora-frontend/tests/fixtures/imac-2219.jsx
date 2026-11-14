// Release 2.2.19 iMac items in the browser: the real components with every API request answered by the test.
// Local development origin only. `?view=` picks the screen.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useLocation } from 'react-router';
import { Toaster } from 'react-hot-toast';
import axios from '../../src/axios.jsx';
import { MainContext } from '../../src/main/MainContext.jsx';
import ProfileVerseLibrary from '../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import PostOpenView, { postOpenState } from '../../src/main/feed/PostOpenView.jsx';
import VerseEngagementActions from '../../src/main/engagement/VerseEngagementActions.jsx';
import VerseHeroLikeArea from '../../src/main/engagement/VerseHeroLikeArea.jsx';
import VerseEngagementHost from '../../src/main/engagement/VerseEngagementHost.jsx';
import ConnectorActivityCard from '../../src/main/profileActivity/cards/ConnectorActivityCard.jsx';
import { MainSupportProvider, useMainSupport } from '../../src/main/support/MainSupportContext.jsx';
import '../../src/index.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/App.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import { packet, pictures } from './imac-2219-data.mjs';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) {
  throw new Error('2.2.19 fixture requires a local development origin');
}
axios.defaults.baseURL = location.origin;
// The signed-in viewer (account 2), as Auth.jsx starts a session: reads owned by another account are discarded.
nativeSessionBoundary.reset(2, { reason: 'session_start' });
const params = new URLSearchParams(location.search);
const view = params.get('view') || 'saved';
const savedItem = { id: 31, contentId: '4870', contentType: 'verse_post', savedAt: new Date(Date.now() - 86400000).toISOString(), sourceVerseKey: 'aesthetics',
  authorUsername: 'member', mediaSnapshot: { packet }, navTarget: { path: '/verse/aesthetics/feed/item?postId=4870', params: { slug: 'aesthetics' } } };
const discordCard = (avatar) => ({ connectorKey: 'discord', identity: { displayName: 'Moon', username: 'moon_garden', accountCreatedAt: '2019-03-02T00:00:00Z', avatar },
  connections: [{ type: 'steam', name: 'moon' }, { type: 'spotify', name: 'moon' }] });

function Where() {
  const location = useLocation();
  return <p data-fixture-location style={{ color: '#666', font: '11px system-ui' }}>{location.pathname}{location.search}|{JSON.stringify(location.state || null)}</p>;
}

function SupportButtons() {
  const support = useMainSupport();
  return <div style={{ display: 'grid', gap: 12 }}>
    <button type="button" onClick={() => support.openFeedback('main')}>Open Send feedback</button>
    <button type="button" onClick={() => support.openBugReport('main')}>Open Report a bug</button>
  </div>;
}

function Hero() {
  const [entered, setEntered] = useState(0);
  return <div className="main-verse-preview-page is-phone-preview"><article className="main-hero-box is-owned-showcase is-preview-page" style={{ height: 504, minHeight: 504 }}>
    <span className="main-hero-media-layer is-current is-visible" style={{ backgroundImage: `url(${pictures[0]})` }} />
    <VerseHeroLikeArea verseId={41} />
    <span className="main-myverses-showcaseHeroShade" />
    <div className="main-myverses-showcaseHeroOverlay is-preview-page"><div className="main-myverses-showcaseHeroActionRow">
      <button type="button" className="main-enter-verse-btn main-myverses-overlayEnterBtn" onClick={() => setEntered(n => n + 1)}>Enter</button>
    </div></div>
    <VerseEngagementActions verseId={41} verse={{ verseId: 41, name: 'Night Garden' }} />
  </article><p data-entered style={{ color: '#666' }}>{entered}</p></div>;
}

// The app opens a post from inside a mounted shell; so does this (PostOpenView portals into .main-shell-root).
function OpenAfterMount() {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(true); }, []);
  return open ? <PostOpenView state={postOpenState(packet)} packet={packet} savedLayout={params.get('layout') === 'saved'} onClose={() => { window.fixtureClosed = (window.fixtureClosed || 0) + 1; }}
    onToggleLike={() => {}} onSave={() => {}} onComment={() => {}} onShare={() => {}} onEnterVerse={() => { window.fixtureEntered = (window.fixtureEntered || 0) + 1; }} onMention={() => {}} /> : null;
}

const screens = {
  // Item 15: the Saved row, and the post it opens.
  saved: () => <section className="main-section main-profile-section is-phone-profile" style={{ position: 'static', overflow: 'visible', height: 'auto', padding: 0, background: 'transparent' }}>
    <ProfileVerseLibrary mode="saved" savedItems={[savedItem]} owner={{ userId: 2 }} viewer={{ id: 2 }} metaMap={{}} onRequireAuth={() => false} />
    <Where /></section>,
  // Item 15's gate: the same open view with and without the Saved layout.
  open: () => <OpenAfterMount />,
  // Item 13: the preview hero's markup (VersePreviewPage) with its stats and double tap.
  hero: () => <><Hero /><VerseEngagementHost /></>,
  // Items 16 and 18: the connections card.
  connector: () => {
    const who = params.get('who') || 'other';
    const card = who === 'other-fallback' ? discordCard('') : discordCard(pictures[1]);
    const hasCard = who !== 'private' && who !== 'loading' && who !== 'failed';
    return <section className="main-section main-profile-section is-phone-profile" style={{ position: 'static', overflow: 'visible', height: 'auto', padding: 0 }}>
      <div className="profile-activity-deck"><ConnectorActivityCard isSelf={who === 'self'} rows={[]} loading={who === 'loading'} error={who === 'failed' ? 'Could not load connections.' : ''}
        discordCard={hasCard ? card : null} isDiscordLinked={hasCard} comingSoonTiles={[{ key: 'spotify', label: 'Spotify', unlocked: false, description: 'Coming soon' }]}
        onRefresh={() => { window.fixtureRetry = (window.fixtureRetry || 0) + 1; }} /></div></section>;
  },
  // Item 20: the support forms.
  support: () => <MainSupportProvider activeSection="feed"><SupportButtons /></MainSupportProvider>,
};
const Screen = screens[view];
createRoot(document.getElementById('root')).render(<BrowserRouter>
  <MainContext.Provider value={{ user: { id: 2, username: 'viewer' }, openProfileForUser: () => {} }}>
    <div className="main-shell-root is-phone" style={{ minHeight: '100vh', background: '#000', padding: '16px 12px', boxSizing: 'border-box' }} data-fixture={view}><Screen /></div>
    <Toaster />
  </MainContext.Provider>
</BrowserRouter>);

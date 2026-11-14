// Release 2.2.18 (iMac item 3): a Verse shared in a DM next to the same Verse's profile post, the real components.
// Local development origin only; every API request is answered by the test.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { MainContext } from '../../src/main/MainContext.jsx';
import SharedVerseCard from '../../src/main/components/SharedVerseCard.jsx';
import { VerseLibraryCard } from '../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import SharedFeedPost from '../../src/main/messages/components/SharedFeedPost.jsx';
import VerseEngagementActions from '../../src/main/engagement/VerseEngagementActions.jsx';
import PostImageGallery from '../../src/components/media/PostImageGallery.jsx';
import '../../src/index.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/App.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) {
  throw new Error('Card fixture requires a local development origin');
}
axios.defaults.baseURL = location.origin;
const hero = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="100%" height="100%" fill="#3a2a4a"/>' + Array.from({ length: 20 }, (_, i) => `<rect x="${i * 40}" width="20" height="600" fill="#c8a06a"/>`).join('') + '</svg>')}`;
const owner = { userId: 7, id: 7, name: 'Night Owl', username: 'night_owl', profilePicture: '', tappable: true };
const verse = { verseId: 41, name: 'Night Garden', slug: 'night-garden', recipeKey: 'aesthetic', templateKey: 'aesthetics', visibility: 'public',
  heroImageUrl: hero, accentColor: '#c8a06a', description: 'Moonlit planting notes and slow photographs.', createdAt: '2026-11-01T10:00:00.000Z',
  stats: { likeCount: 12, commentCount: 3, shareCount: 2, memberCount: 40 } };
const card = { ...verse, memberCount: 40, author: owner, anonymous: false, stats: { likeCount: 12, commentCount: 3, shareCount: 2 } };
const anonymousCard = { ...card, verseId: 42, name: 'Unsigned Verse', author: null, anonymous: true };
const view = new URLSearchParams(location.search).get('view') || 'both';
// Item 4: a shared Aesthetic post in a chat (the same bubble width as a DM message column), and item 21: a Verse heart.
const screens = {
  dmpost: () => <div className="main-chat-panel" style={{ paddingLeft: 66, maxWidth: '100%' }}><SharedFeedPost sharedContent={{ contentId: '4870', contentType: 'verse_post' }} threadId={2} messageId={9} onOpenPost={() => {}} /></div>,
  like: () => <div className="main-verses-mobile-card-actions" style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fff' }}><VerseEngagementActions verseId={41} verse={verse} /></div>,
  // Item 9: the shared full-screen viewer; `?black=1` gives its slide its own black, as the Aesthetic viewer's has.
  viewer: () => <>
    {new URLSearchParams(location.search).get('black') ? <style>{'.rora-post-gallery-slide { background: #000; }'}</style> : null}
    <p style={{ color: '#fff', font: '20px system-ui' }}>The page under the viewer</p>
    <PostImageGallery post={{ packetId: 'p-1', verse: { verseKey: 'aesthetics' } }} items={[{ url: hero, type: 'image', name: 'Picture' }]} verseId={41}
      onClose={() => { window.fixtureClosed = (window.fixtureClosed || 0) + 1; }} />
  </>,
};
const Extra = screens[view];
createRoot(document.getElementById('root')).render(Extra ? <BrowserRouter><MainContext.Provider value={{ user: { id: 2, username: 'viewer' } }}>
  <div className="main-shell-root is-phone" style={{ minHeight: '100vh', background: '#000', padding: '16px 12px', boxSizing: 'border-box' }} data-fixture={view}><Extra /></div>
</MainContext.Provider></BrowserRouter> : <BrowserRouter>
  <MainContext.Provider value={{ user: { id: 2, username: 'viewer' } }}>
    <div className="main-shell-root is-phone" style={{ minHeight: '100vh', background: '#000', padding: '16px 12px', boxSizing: 'border-box', display: 'grid', gap: 22 }}>
      {view !== 'dm' ? <section data-fixture="profile" className="main-section main-profile-section is-phone-profile" style={{ position: 'static', overflow: 'visible', height: 'auto', padding: 0, background: 'transparent' }}><p style={{ color: '#888', font: '12px system-ui', margin: '0 0 6px' }}>Profile post</p>
        <VerseLibraryCard verse={verse} owner={owner} viewer={{ id: 2 }} onPreview={() => { window.fixturePreview = (window.fixturePreview || 0) + 1; }} onRequireAuth={() => {}} onShareTarget={() => {}} onHidden={() => {}} /></section> : null}
      <section data-fixture="dm"><p style={{ color: '#888', font: '12px system-ui', margin: '0 0 6px' }}>Shared in a DM</p>
        <SharedVerseCard card={card} onPreview={() => { window.fixtureDmPreview = (window.fixtureDmPreview || 0) + 1; }} onAuthor={() => {}} /></section>
      {view === 'dm' ? <section data-fixture="anonymous"><SharedVerseCard card={anonymousCard} onPreview={() => {}} /></section> : null}
    </div>
  </MainContext.Provider>
</BrowserRouter>);

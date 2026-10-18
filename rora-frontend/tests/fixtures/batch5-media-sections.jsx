import VerseGenerateFlow from '../../src/pages/VerseGenerateFlow.jsx';
import clip from '../../../embed-worker/proofs/fixtures/real-encoder/mp4_faststart.mp4?url';
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import useFeedMediaZoom from '../../src/main/feed/useFeedMediaZoom.js';
import AttachmentPicker from '../../src/main/messages/components/AttachmentPicker.jsx';
import { reorderAttachments } from '../../src/main/messages/lib/reorderAttachments.js';
import ProfileActivityBar from '../../src/main/profileActivity/ProfileActivityBar.jsx';
import ConnectorActivityCard from '../../src/main/profileActivity/cards/ConnectorActivityCard.jsx';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/index.css';

axios.get = async () => ({ data: {} });
axios.post = () => { throw new Error('Fixture forbids mutations'); };
const image = color => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="${color}"/><circle cx="180" cy="180" r="90" fill="white"/><path d="M0 400L600 0" stroke="black" stroke-width="20"/></svg>`)}`;
const photos = ['#873544', '#37795d', '#395c87', '#786337'].map((color, i) => ({ id: `photo-${i}`, name: `fixture-${i}.svg`, type: 'image/svg+xml', previewUrl: image(color) }));
function Fixture() {
  const zoom = useRef(null);
  const [files, setFiles] = useState([...photos, { id: 'video', name: 'fixture.mp4', type: 'video/mp4', previewUrl: clip }]);
  const [creatorOpen, setCreatorOpen] = useState(false);
  useFeedMediaZoom(zoom);
  window.fixture = { files: () => files.map(file => file.id), clicks: window.fixture?.clicks || 0 };
  const timeline = Array.from({ length: 4 }, (_, i) => ({ verseKey: 'reader', displayName: 'A reader Verse', instanceKey: 'v:999', eventType: 'visit', createdAt: new Date(Date.now() - i * 60000).toISOString() }));
  return <div className="main-shell-root is-phone" style={{ background: '#000', color: '#fff', height: '100vh', overflow: 'auto' }}>
    <div style={{ height: 900 }} />
    <section ref={zoom} className="main-joined-post-chrome" style={{ margin: 16 }}>
      <button className="main-media-single" style={{ display: 'block', padding: 0, border: 0, width: '100%' }} onClick={() => window.fixture.clicks++}>
        <img id="zoom-image" src={photos[0].previewUrl} style={{ display: 'block', width: '100%' }} />
      </button>
      <div className="main-recipe-media"><video id="zoom-video" src={clip} muted controls loop playsInline style={{ width: '100%', height: 210, objectFit: 'cover' }} /></div>
    </section>
    <section id="attachments" style={{ padding: 16 }}><AttachmentPicker files={files} onRemove={id => setFiles(old => old.filter(file => file.id !== id))} onReorder={(from, to) => setFiles(old => reorderAttachments(old, from, to))} /></section>
    <div className="main-chat-row is-self is-pending" style={{ padding: 16 }}><div className="main-chat-media is-grouped-media" data-media-count="3">{photos.map(photo => <button key={photo.id} className="main-chat-attachment-link is-image"><img src={photo.previewUrl} /></button>)}</div></div>
    <section className="main-profile-section is-phone-profile" style={{ padding: 16 }}><ProfileActivityBar isPhone viewerRelation="other" profile={{ core: { userId: 999 }, activity: { verseActivity: { sessionPresence: { state: 'active', verse: timeline[0], lastActiveAt: new Date().toISOString() }, todayTimeline: timeline, countsByVerse: { reader: 4 }, lastEventAt: new Date().toISOString() }, friendsActivity: { recentActivity: Array.from({ length: 8 }, (_, i) => ({ id: i, displayName: `Fixture ${i}`, username: `fixture${i}`, createdAt: new Date().toISOString(), eventType: 'friend_created_verse' })) } } }} /></section>
    <section id="connector-scroll-fixture" className="main-profile-section is-phone-profile" style={{ padding: 16 }}>
      {[false, true].map(populated => <div key={String(populated)} className="profile-activity-deck-slide" data-populated={String(populated)}>
        <ConnectorActivityCard isSelf rows={populated ? [{ summary: 'Fixture connection' }] : []} comingSoonTiles={Array.from({ length: 6 }, (_, i) => ({ key: i, label: `Fixture ${i}`, description: 'Coming soon' }))} />
      </div>)}
    </section>
    <button id="open-creator" onClick={() => setCreatorOpen(true)}>Open creator gesture fixture</button>
    {creatorOpen ? <VerseGenerateFlow onClose={() => setCreatorOpen(false)} /> : null}
    <div style={{ height: 400 }} />
  </div>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);

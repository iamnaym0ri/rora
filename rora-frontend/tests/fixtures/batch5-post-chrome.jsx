import ProfileVerseLibrary from '../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import { AuthContext } from '../../src/authContext.js';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { MainContext } from '../../src/main/MainContext.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { useUserModeration } from '../../src/main/moderation/userModerationContext.js';
import JoinedPostChrome from '../../src/main/feed/JoinedPostChrome.jsx';
import NativeVerseTitle from '../../src/main/feed/NativeVerseTitle.jsx';
import { ReaderWorkCard, ShowcaseWorkCard } from '../../src/main/components/renderers/RecipePacketCards.jsx';
import { GenericPacketCard } from '../../src/main/components/renderers/RendererFamilies.jsx';
import { MobileBottomSheet } from '../../src/main/mobile/MobileOverlayPrimitives.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import { confirmRora } from '../../src/platform/confirmRora.js';
import '../../src/theme/theme.css';
import '../../src/verses/identityFonts.css';
import '../../src/main/main.css';
import '../../src/main/feed/feedBatch.css';
import '../../src/mobile/mobileExperience.css';

nativeSessionBoundary.reset(30);
window.calls = []; window.mode = 'failure';
axios.get = async url => { window.calls.push({ method: 'get', url }); return { data: {} }; };
axios.post = async (url, body) => {
  window.calls.push({ method: 'post', url, body });
  const success = () => ({ status: 201, data: { reportId: 'isolated-report', status: 'open' } });
  if (window.mode === 'hold') return new Promise(resolve => { window.finishReport = () => resolve(success()); });
  if (window.mode === 'success') return success();
  if (window.mode === 'malformed') return { status: 200, data: {} };
  throw { response: { status: window.mode === 'duplicate' ? 409 : 503, data: { error: window.mode === 'duplicate' ? 'You have already reported this content' : 'PRIVATE_SERVER_DEBUG' } } };
};
const kinds = ['reader', 'showcase_wall', 'channel_hub', 'aesthetics', 'tech', 'car', 'anime'];
const packet = kind => ({ packetId: `isolated-${kind}`, packetType: 'post', verse: { verseId: 999, verseKey: kind, recipeKey: kind, verseName: `Fixture ${kind}` },
  content: { contentId: '9991', contentType: kind === 'reader' ? 'reader_work' : 'verse_post', authorUsername: 'fixture' },
  meta: { authorUserId: 80, createdAt: '2026-10-17T10:00:00Z' }, payload: { text: 'A post from an isolated fixture', extra: { recipeContent: { title: 'Isolated native work', excerpt: 'A longer isolated story to check the top right corner.' } }, stats: {}, actions: [] } });
function Content() {
  const { openReport } = useUserModeration();
  const [parent, setParent] = useState(false);
  const [saved, setSaved] = useState({});
  window.resetSession = () => nativeSessionBoundary.reset(31);
  return <main className="main-shell-root is-phone" style={{ width: '100%', height: 'auto', padding: 16, color: '#fff', background: '#000' }}>
    <button id="parent" onClick={() => setParent(true)}>Open comments fixture</button>
    <button id="celebrate" onClick={() => confirmRora('Joined', { celebrate: true })}>Celebrate fixture</button>
    {kinds.map(kind => {
      const post = packet(kind); post.meta.isSaved = saved[kind] === true;
      const Card = kind === 'reader' ? ReaderWorkCard : kind === 'showcase_wall' ? ShowcaseWorkCard : GenericPacketCard;
      return <section key={kind} data-kind={kind} style={{ marginBottom: 24 }}>
        <NativeVerseTitle as="h3" packet={post}>{post.verse.verseName}</NativeVerseTitle>
        <JoinedPostChrome packet={post} onSave={async value => { window.calls.push({ method: 'save', packetId: value.packetId }); setSaved(old => ({ ...old, [kind]: !old[kind] })); }}>
          <Card packet={post} />
        </JoinedPostChrome>
      </section>;
    })}
    <section id="profile-fixture" className="main-profile-section is-phone-profile"><ProfileVerseLibrary mode="content"
      verses={[{ verseId: 1001, name: 'Profile Reader', recipeKey: 'reader', visibility: 'public', createdAt: '2026-10-17T10:00:00Z', stats: {} },
        { verseId: 1002, name: 'Custom native title', recipeKey: 'channel_hub', identity: { nativeFontFamily: 'Georgia, serif' }, visibility: 'public', createdAt: '2026-10-17T10:00:00Z', stats: {} }]}
      viewer={{id:30}} owner={{id:80,displayName:'Fixture owner'}} /></section>
    <MobileBottomSheet open={parent} title="Parent comments" onClose={() => setParent(false)}><button id="nested-report" onClick={() => void openReport({ subjectType: 'comment', subjectId: '9992' })}>Report fixture comment</button></MobileBottomSheet>
  </main>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{user:{id:30}}}><MainContext.Provider value={{ user: { id: 30 } }}><UserModerationProvider><Content /></UserModerationProvider><AppNoticeHost /></MainContext.Provider></AuthContext.Provider></BrowserRouter>);

/* eslint-disable react-refresh/only-export-components -- Local actual-library fixture. */
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import ProfileVerseLibrary from '../../src/main/profileLibrary/ProfileVerseLibrary.jsx';
import VerseEngagementActions from '../../src/main/engagement/VerseEngagementActions.jsx';
import UserModerationProvider from '../../src/main/moderation/UserModerationProvider.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const user = { id: 900001, username: 'fixture-owner', name: 'Fixture Owner' };
nativeSessionBoundary.reset(user.id);
const identity = id => ({ name: `Fixture Verse ${id}`, description: 'Generated shapes and fixture text', descriptionState: 'present', nativeFontFamily: 'Georgia' });
const verse = id => ({ verseId: id, name: `Fixture Verse ${id}`, slug: `fixture-${id}`, recipeKey: 'reader', visibility: 'public', createdAt: '2026-11-01T00:00:00Z', identity: identity(id), stats: { likeCount: 3, commentCount: 5, shareCount: 2, memberCount: 4 } });
const f = window.libraryCountFixture = { reads: [], batches: [], writes: [], backgroundWrites: [], unexpected: [], held: [], hold: false, fail: false, likeCount: 3, commentCount: 5, liked: false, ack: { liked: true, likeCount: 12 } };
const item = id => ({ verseId: id, identity: identity(id), stats: { likeCount: f.likeCount, commentCount: f.commentCount, shareCount: 2, viewerLiked: f.liked }, viewer: { canLike: true, commentAccess: 'open' } });
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const url = config.url, answer = data => ({ data, status: 200, config, headers: {} });
  if (config.method === 'get') {
    f.reads.push(url);
    if (url === '/rora/main/verses/engagement') {
      f.batches.push(config.params.ids);
      if (f.fail) throw Error('Fixture network failure');
      const response = answer({ items: config.params.ids.split(',').map(id => item(Number(id))) });
      return f.hold ? new Promise(resolve => f.held.push(() => resolve(response))) : response;
    }
    if (url.endsWith('/comments')) return answer({ commentAccess: 'read_write', comments: [{ id: 81, verseId: 7, body: 'Existing fixture comment', userId: user.id, displayName: 'Fixture Owner', username: user.username, createdAt: '2026-11-03T00:00:00Z' }], capabilities: { canComment: true, canReply: true }, canComment: true });
    if (url === '/rora/main/held-text') return answer({ ok: true, items: [], nextCursor: null });
    if (url === '/rora/main/settings/blocks') return answer({ blocks: [] });
  } else {
    if (url === '/rora/main/usage/heartbeat') { f.backgroundWrites.push(url); return answer({ ok: true }); }
    f.writes.push(url);
    if (url === '/rora/main/verses/7/like') { f.liked = f.ack.liked; f.likeCount = f.ack.likeCount; return answer(f.ack); }
  }
  f.unexpected.push(`${config.method} ${url}`); throw Error('Unexpected fixture request');
};
function Fixture() {
  const [mounted, setMounted] = useState(true), [account, setAccount] = useState(user);
  f.unmount = () => setMounted(false);
  f.retire = () => { nativeSessionBoundary.reset(null); setMounted(false); setAccount(null); };
  return <MemoryRouter><AuthContext.Provider value={{ user: account }}><MainContext.Provider value={{ user: account, openProfileForUser: () => {} }}><UserModerationProvider>
    <div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`} style={{ height: '100dvh', overflow: 'auto' }}>
      {mounted && <main className="main-profile-card-placement" style={{ maxWidth: 760, margin: '0 auto' }}>
        <ProfileVerseLibrary mode="content" verses={[verse(7)]} owner={{ userId: user.id, name: user.name }} viewer={account || {}} />
        <div id="duplicate" style={{ padding: 20 }}><VerseEngagementActions verseId={7} verse={verse(7)} /></div>
        <div style={{ height: 1800 }} />
        <div id="offscreen"><VerseEngagementActions verseId={8} verse={verse(8)} /></div>
      </main>}
    </div>
  </UserModerationProvider></MainContext.Provider></AuthContext.Provider></MemoryRouter>;
}
document.documentElement.dataset.roraTheme = 'dark';
createRoot(document.getElementById('root')).render(<Fixture/>);

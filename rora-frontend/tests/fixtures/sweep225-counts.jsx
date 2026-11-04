import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import FeedSection from '../../src/main/sections/FeedSection.jsx';
import JoinedVerseMediaTile from '../../src/main/feed/JoinedVerseMediaTile.jsx';
import useVisiblePostCounts from '../../src/main/feed/useVisiblePostCounts.js';
import useCommentController from '../../src/components/discussion/useCommentController.js';
import { commentResource } from '../../src/main/feed/commentModel.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
if (!import.meta.env.DEV) throw Error('Fixture only');
const mode = new URLSearchParams(location.search).get('mode') || 'feed';
const user = { id: 900001, username: 'fixture-count-owner' };
nativeSessionBoundary.reset(user.id);
const art = color => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/></svg>`)}`;
const packet = { packetId: 'count-fixture-42', packetType: 'media', renderVariant: 'default', verse: { verseId: 900010, verseKey: 'aesthetics', verseName: 'Fixture Verse' }, content: { contentType: 'verse_post', contentId: '42' },
  payload: { text: 'Generated shapes only', mediaPresentation: { contentKind: 'slideshow', mediaItems: [{ url: art('#4c3769'), width: 400, height: 300 }, { url: art('#47764c'), width: 400, height: 300 }] },
    actions: [{ key: 'like', endpoint: '/rora/main/feed/posts/42/like', active: false }, { key: 'comment', endpoint: '/rora/main/feed/posts/42/interaction' }], stats: { likeCount: 7, commentCount: 3, shareCount: 2 } }, meta: { createdAt: '2026-11-03T00:00:00Z' } };
const totals = (extra = {}) => ({ postId: '42', likeCount: 12, commentCount: 8, shareCount: 5, measuredAt: '2026-11-04T01:00:00Z', ...extra });
const f = window.countFixture = { reads: [], writes: [], events: [], totals: totals(), ack: { liked: true, likeCount: null, counts: null, countsUnavailable: true }, pending: [], hold: false, fail: false, applied: [] };
let commentId = 80;
const row = (id, text, extra = {}) => ({ id: String(id), postId: '42', text, userId: user.id, username: user.username, createdAt: '2026-11-03T00:00:00Z', canManage: true, ...extra });
axios.get = async (url, config) => {
  f.reads.push({ url, params: config?.params });
  if (url === '/rora/main/feed/joined-verses') return { data: { packets: [packet], hasMore: false } };
  if (url === '/rora/main/friends-corner') return { data: { friends: [] } };
  if (url === '/rora/main/verses/metadata') return { data: { metadata: {} } };
  if (url.endsWith('/interactions')) return { data: { interactions: [row(80, 'Original fixture comment')] } };
  if (url === '/rora/main/content/counts') {
    if (f.hold) return new Promise(resolve => f.pending.push(resolve));
    if (f.fail) throw Error('Fixture 503');
    return { data: { items: [{ postId: '42', counts: f.totals }, { postId: '43', counts: totals({ postId: '43' }) }] } };
  }
  throw Error(`Unexpected fixture read ${url}`);
};
axios.post = async (url, body) => { f.writes.push({ method: 'post', url });
  if (url.endsWith('/like')) return { data: f.ack };
  if (url.endsWith('/interaction')) return { data: { interaction: row(++commentId, body.text, { parentCommentId: body.parentCommentId }), counts: f.totals } };
  throw Error(`Unexpected fixture post ${url}`);
};
axios.patch = async (url, body) => { f.writes.push({ method: 'patch', url }); return { data: { interaction: row(url.split('/').pop(), body.text, { editedAt: '2026-11-04T01:00:00Z' }), counts: f.totals } }; };
axios.delete = async url => { f.writes.push({ method: 'delete', url }); return { data: { deleted: true, commentId: url.split('/').pop(), counts: f.totals } }; };
axios.put = async () => { throw Error('Fixture forbids PUT'); };
const noop = () => {};
const main = { user, openProfileByUsername: noop, openProfileForUser: noop, pushInboxFocusIntent: noop, setVerseSettingsOpen: noop };
export function Tile() {
  const [value, setValue] = useState(packet);
  f.bump = () => setValue(previous => ({ ...previous, payload: { ...previous.payload, stats: { likeCount: 12, commentCount: 8, shareCount: 5 } } }));
  f.replace = () => setValue(previous => ({ ...previous, packetId: 'replacement' }));
  return <JoinedVerseMediaTile packet={value} viewerUserId={user.id} mobileMode={false} />;
}
export function Quiet() {
  const rootRef = useRef(null);
  useVisiblePostCounts({ rootRef, accountId: user.id, enabled: true, capture: () => 'fixture-snapshot', apply: (items, snapshot) => f.applied.push({ items, snapshot }) });
  return <div ref={rootRef} style={{ height: 300, overflow: 'auto' }} data-testid="count-scroller"><div data-count-post-id="42" style={{ height: 600 }}>Visible fixture card</div><div data-count-post-id="43" style={{ height: 600 }}>Offscreen fixture card</div></div>;
}
const resource = commentResource(packet);
export function Comments() {
  const model = useCommentController({ resource, packet, accountId: user.id, open: true, onCountChange: (_packet, delta, data) => f.events.push({ delta, data }) });
  f.model = model;
  return <><textarea aria-label="Fixture comment" value={model.composerText} onChange={e => model.setDraft(e.target.value)} /><button onClick={() => model.submit()}>Submit fixture comment</button><output>{model.rows.map(row => row.text).join('|')}</output></>;
}
export function Fixture() {
  const [mounted, setMounted] = useState(true); f.unmount = () => setMounted(false);
  return <AuthContext.Provider value={{ user }}><MainContext.Provider value={main}><MemoryRouter initialEntries={['/app/feed']}><div className={`main-shell-root${innerWidth < 600 ? ' is-phone' : ''}`}><div style={{ height: '100dvh', minHeight: 0 }}>{mounted && (mode === 'tile' ? <Tile /> : mode === 'quiet' ? <Quiet /> : mode === 'comments' ? <Comments /> : <FeedSection />)}</div></div></MemoryRouter></MainContext.Provider></AuthContext.Provider>;
}
document.documentElement.dataset.roraTheme = 'dark';
createRoot(document.getElementById('root')).render(<Fixture />);

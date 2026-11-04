/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import BasePhoneFeed from '../../src/verses/aestheticPhone/AestheticPhoneFeed.jsx?sweepCountsBase';
import PhoneFeed from '../../src/verses/aestheticPhone/AestheticPhoneFeed.jsx';
import PhoneFocus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx';
import NativeWorkDiscussion from '../../src/components/discussion/NativeWorkDiscussion.jsx';
import useLegacyVerseComments from '../../src/platform/useLegacyVerseComments.js';
import VersePostCount from '../../src/verses/VersePostCount.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
import '../../src/verse.css';
import '../../src/verse-reader.css';
import '../../src/verse-showcase.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const surface = new URLSearchParams(location.search).get('surface') || 'feed';
const user = { id: 900001 }, noop = () => {};
nativeSessionBoundary.reset(user.id);
const f = window.verseCountsFixture = { calls: [], writes: [], unexpected: [], held: [], hold: false, fail: false, likeCount: 3, commentCount: 5, ack: 12, nativeRows: 1 };
const totals = (id, likes = f.likeCount) => ({ postId: String(id), likeCount: likes, commentCount: f.commentCount, shareCount: 1, measuredAt: '2026-11-04T04:00:00Z' });
const row = { id: 71, text: 'Generated shapes for count fixture', text_content: 'Generated shapes for count fixture',
  author: { id: 9001, username: 'fixture', displayName: 'Fixture Author' }, verse_subaccount_id: 9001, isOwner: true,
  media: [{ url: '/tests/fixtures/sweep225-showcase.svg', type: 'image' }], coverUrl: '/tests/fixtures/sweep225-showcase.svg',
  contentFamily: 'image_dominant', mediaType: 'image', postType: 'image', likeCount: 3, commentCount: 5 };
const comment = id => ({ id: String(id), text: `Fixture discussion ${id}`, postId: '71', createdAt: '2026-11-04T04:00:00Z',
  author: { displayName: 'Fixture Author', subaccountId: 9001 }, replies: [], canManage: true });
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const { url, method } = config; f.calls.push({ url, method, params: config.params });
  const answer = (data, status = 200) => ({ data, status, config, headers: {} });
  if (method === 'get') {
    if (url === '/rora/main/content/counts') {
      if (f.fail) throw Error('Fixture count read failed');
      const data = answer({ items: config.params.postIds.split(',').map(id => ({ postId: id, counts: totals(id) })) });
      return f.hold ? new Promise(resolve => f.held.push(() => resolve(data))) : data;
    }
    if (url === '/verses/feed') return answer({ items: [row], nextCursor: null });
    if (url === '/verses/feed/item') return answer({ post: row, related: [] });
    if (url.endsWith('/discussion')) return answer({ threads: Array.from({ length: f.nativeRows }, (_, i) => comment(81 + i)), capabilities: { canComment: true, canReply: true }, cursor: null });
    if (url.endsWith('/comments')) return answer({ comments: [comment(81)] });
    if (url.endsWith('/held-text')) return answer({ ok: true, items: [], nextCursor: null });
    if (url.endsWith('/boards')) return answer({ boards: [] });
    if (url.endsWith('/my-saves')) return answer({ items: [], boardIds: [] });
  } else {
    if (url === '/rora/main/usage/heartbeat' || /\/feed\/(seed-event|event)$/.test(url)) return answer({ ok: true });
    f.writes.push({ url, method });
    if (url === '/verses/posts/71/like') return answer({ payload: { liked: true, like_count: f.ack }, counts: f.ack == null ? null : totals(71, f.ack) });
    if (url === '/verses/posts/71/comments') {
      const data = JSON.parse(config.data); f.commentCount = 14;
      return answer({ comment: { ...comment(82), text: data.text }, counts: totals(71) }, 201);
    }
  }
  f.unexpected.push(`${method} ${url}`); throw Error('Unexpected fixture call');
};
function Legacy() {
  const model = useLegacyVerseComments({ postId: 71, verseType: 'aesthetics', verseId: 81 });
  return <section><p>Comments: <VersePostCount item={row} field="commentCount" value={5} /></p>
    <textarea aria-label="Legacy draft" value={model.text} onChange={e => model.setText(e.target.value)} />
    <button onClick={model.send}>Send fixture comment</button><p>{model.actionError}</p>{model.rows.map(row => <p key={row.id}>{row.text}</p>)}</section>;
}
function Fixture() {
  const [routeState, setRouteState] = useState({}), [mounted, setMounted] = useState(true), [account, setAccount] = useState(user);
  f.unmount = () => setMounted(false); f.retire = () => { nativeSessionBoundary.reset(null); setMounted(false); setAccount(null); };
  const ctx = { verseId: 81, verseType: 'aesthetics', verseName: 'Fixture Verse', routeState, setRouteState, emitIntent: noop,
    userSubAccount: { id: 9001, username: 'fixture' }, verseSettings: {}, verseRuntime: { verseId: 81, verseType: 'aesthetics', subaccountId: 9001, userId: user.id } };
  return <AuthContext.Provider value={{ user: account }}><VerseContext.Provider value={ctx}>
    <main style={{ background: '#282e29', color: '#ede3cf', minHeight: '100dvh', padding: 12 }}>
      {mounted && <><div className="rora-verse-runtime is-phone" data-archetype="aesthetic">
        {surface === 'feed-baseline' ? <BasePhoneFeed onOpenExplore={noop} /> : surface === 'feed' ? <PhoneFeed onOpenExplore={noop} /> : surface === 'focus' ? <PhoneFocus postId={71} initialPost={row} />
          : surface === 'legacy' ? <Legacy /> : <NativeWorkDiscussion coordinate={{ verseId: 81, workId: 'native-work-A', recipeKey: surface }}
            renderComment={row => <p data-native-comment={row.id}>{row.text}</p>} />}
      </div>
        {!['reader', 'showcase_wall'].includes(surface) && <>
          <div id="duplicate">Duplicate: <VersePostCount item={row} field="likeCount" value={3} />
            <textarea aria-label="Preserved draft" defaultValue="keep draft" /></div>
          <div style={{ height: 1500 }} />
          <div id="offscreen"><VersePostCount item={{ id: 72 }} field="likeCount" value={4} /></div>
          <div id="seed"><VersePostCount item={{ id: 71, entityKind: 'seed_asset' }} field="likeCount" value={6} /></div>
        </>}
      </>}
    </main>
  </VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);

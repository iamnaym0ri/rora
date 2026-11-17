/* eslint-disable react-refresh/only-export-components -- Isolated consumer fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import Feed from '../../src/verses/aestheticPhone/AestheticPhoneFeed.jsx';
import Focus from '../../src/verses/aestheticPhone/AestheticPhonePostFocus.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import AppNoticeHost from '../../src/platform/AppNoticeHost.jsx';
import axios from '../../src/axios.jsx';
import fixture from '../../../docs/reports/platform-sweep-2026-10/server/contracts/pexels-as-posts-2026-11-09.fixtures.json';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/main/moderation/moderation.css';
import '../../src/verse.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const query = new URLSearchParams(location.search), legacy = query.has('legacy');
const f = window.pexelsFixture = { calls: [], unexpected: [], fail: false, unavailable: query.has('unavailable') };
const canvas = document.createElement('canvas'); canvas.width = canvas.height = 16;
canvas.getContext('2d').fillRect(0, 0, 16, 16);
const row = { ...fixture.focus.post, ...fixture.carriedLikeFocus, media: [{ url: canvas.toDataURL(), type: 'image' }],
  // An old reader can leave these behind. Numeric identity must still win.
  seedAssetId: fixture.focus.post.curation.seedAssetId, contentOrigin: 'editorial_seed' };
const held = { id: row.curation.seedId, coverUrl: row.media[0].url, contentOrigin: 'editorial_seed' };
let liked = true, saved = false, comments = [];
nativeSessionBoundary.reset(900001);
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const { url, method, params } = config;
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  f.calls.push({ url, method, params, body });
  const answer = (data, status = 200) => ({ data, status, headers: {}, config });
  const reject = status => { throw new axios.AxiosError('Fixture refusal', 'ERR_BAD_RESPONSE', config, null, { status, data: { error: 'Curated item not available' }, config, headers: {} }); };
  if (method === 'get') {
    if (url === '/verses/feed') return answer({ items: params.excludeIds ? [] : [legacy ? held : { ...row, liked_by_me: liked }], nextCursor: null });
    if (url === '/verses/feed/item') { if (f.unavailable) reject(404); return answer({ post: { ...row, liked_by_me: liked, like_count: liked ? 1 : 0 } }); }
    if (url.endsWith('/comments')) return answer({ comments });
    if (url.endsWith('/held-text')) return answer({ items: [] });
    if (url === '/verses/boards') return answer({ boards: [fixture.boardSave.body.board] });
    if (url.endsWith('/my-saves')) return answer({ boardIds: saved ? [91] : [] });
    if (url.endsWith('/content-policy')) return answer({ verseId: 81, allowImageSave: false, revision: 0 });
    if (url.endsWith('/counts')) return answer({ items: [] });
  }
  if (url === '/verses/feed/event') return answer({ ok: true });
  if (method === 'post' && f.fail) reject(403);
  if (method === 'post' && url === '/verses/posts/9001/like') { liked = !liked; return answer(liked ? fixture.relike : fixture.unlike); }
  if (method === 'post' && url === '/verses/posts/9001/comments') { comments = [fixture.commentCreate.body.comment]; return answer(fixture.commentCreate.body); }
  if (method === 'post' && url === '/verses/boards/91/items') { saved = true; return answer(fixture.boardSave.body); }
  if (method === 'delete' && url === '/verses/boards/91/items/9001') { saved = false; return answer({ ok: true }); }
  if (method === 'post' && url === '/rora/main/moderation/report') return answer({ reportId: 99001, status: 'open' }, 201);
  f.unexpected.push(`${method} ${url}`); throw Error('Unexpected fixture request');
};
function Fixture() {
  const [routeState, setRouteState] = useState(query.has('focus') ? { postFocus: { postId: legacy ? held.id : row.id, post: legacy ? held : row } } : {});
  const emitIntent = intent => {
    if (intent.type === 'OPEN_POST_FOCUS') setRouteState({ postFocus: intent.payload });
    else if (intent.type === 'CLOSE_POST_FOCUS') setRouteState({});
  };
  const ctx = { verseId: 81, verseType: 'aesthetics', routeState, setRouteState, emitIntent, verseSettings: {},
    userSubAccount: { id: 9001, username: 'fixture' }, verseRuntime: { verseId: 81, verseType: 'aesthetics', subaccountId: 9001, userId: 900001 } };
  const focus = routeState.postFocus;
  return <AuthContext.Provider value={{ user: { id: 900001 } }}><VerseContext.Provider value={ctx}>
    <div className="rora-verse-runtime is-phone" data-archetype="aesthetic" style={{ height: '100dvh' }}>
      <main className="av-phone-content" style={{ height: '100%', overflowY: 'auto' }}>
        {focus ? <Focus key={focus.postId} postId={focus.postId} initialPost={focus.post} /> : <Feed />}
      </main>
    </div>
  </VerseContext.Provider></AuthContext.Provider>;
}
// Release 2.2.19h: errors are toasts, so the fixture mounts the app's notice host (as the app does).
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /><AppNoticeHost /></BrowserRouter>);

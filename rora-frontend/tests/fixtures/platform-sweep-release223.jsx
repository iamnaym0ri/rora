/* eslint-disable react-refresh/only-export-components -- Isolated synthetic-account regression fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import AestheticPhoneComposer from '../../src/verses/aestheticPhone/AestheticPhoneComposer.jsx';
import AestheticPhoneFeed from '../../src/verses/aestheticPhone/AestheticPhoneFeed.jsx';
import AestheticPhoneProfile from '../../src/verses/aestheticPhone/AestheticPhoneProfile.jsx';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/verses/aestheticPhone/verse-aesthetic-phone.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const account = 999, verseId = 998, persona = 997, stages = new Map();
nativeSessionBoundary.reset(account);
window.fixtureCalls = [];
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const answer = data => ({ data, status: 200, headers: {}, config });
  window.fixtureCalls.push(config.url);
  if (config.url.includes('/uploads/')) {
    const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    if (config.url.endsWith('/status')) return answer(stages.get(config.url.slice(0, -7)) || { contract: 'composer-stage-2026-11-01.2', state: 'absent' });
    const result = { contract: 'composer-stage-2026-11-01.2', state: 'stored', media: { slot: 0, source: JSON.parse(body.get('source')) }, expiresAt: new Date(Date.now() + 3600000).toISOString() };
    stages.set(config.url, result); return answer(result);
  }
  if (config.url === '/verses/aesthetic/posts/create') return answer({ postId: 995, review: { status: 'in_review', stage: 'human' } });
  if (config.url === '/verses/feed') return answer({ items: [] });
  if (/\/subacc\/\d+$/.test(config.url)) return answer({ user: { id: config.url.endsWith('/997') ? persona : 996, profiledata: { username: 'fixture' } }, me: { id: persona } });
  if (config.url.endsWith('/posts')) return answer({ posts: [] });
  if (config.url.endsWith('/saved')) return answer({ posts: [] });
  if (config.url.endsWith('/boards')) return answer({ boards: [] });
  if (config.url.endsWith('/event')) return answer({ ok: true });
  throw Error(`Unmocked request ${config.url}`);
};
function Fixture() {
  const [screen, setScreen] = useState('compose');
  const context = { verseRuntime: { userId: account, subaccountId: persona, verseId, verseType: 'aesthetics' },
    userSubAccount: { id: persona, profiledata: { username: 'fixture' } }, verseSettings: {}, routeState: {}, setRouteState() {},
    emitIntent: event => { if (event.type === 'POST_CREATED') setScreen('feed'); } };
  window.fixtureScreen = setScreen;
  return <VerseContext.Provider value={context}><div className="rora-verse-runtime is-phone" data-archetype="aesthetic" style={{ height: '100dvh' }}><div className="av-phone-shell">
    {screen === 'compose' ? <AestheticPhoneComposer verseName="fixture" /> : screen === 'feed' ? <AestheticPhoneFeed />
      : screen === 'profile' || screen === 'other' ? <AestheticPhoneProfile subAccId={screen === 'other' ? 996 : persona} />
        : <div className="av-phone-chat-detail"><header>Fixture room</header><div className="av-phone-chat-detail__list">Benign content</div><div className="av-phone-chat-detail__composer"><button>Attach</button><textarea aria-label="Room message" /><button>Send</button></div></div>}
  </div></div></VerseContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: account } }}><Fixture /></AuthContext.Provider></BrowserRouter>);

import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, useNavigate, useLocation } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import MainDmIsland from '../../src/main/messages/notifications/MainDmIsland.jsx';
import { activeMainConversation } from '../../src/main/messages/notifications/activeMainConversation.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import axios from '../../src/axios.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';

if (!import.meta.env.DEV) throw Error('sweep225-island fixture only');
const state = { rows: [], enabled: true, relation: null, blockedByTarget: false, requests: [], writes: 0, pending: null, hold: false };
window.islandFixture = state;
nativeSessionBoundary.reset(900001);
axios.get = async (url, config) => {
  state.requests.push(url);
  if (url === '/rora/main/messages/threads') {
    if (state.hold) return new Promise(resolve => { state.pending = { resolve, signal: config?.signal }; });
    return { data: { threads: structuredClone(state.rows) } };
  }
  if (url === '/rora/main/settings') return { data: { settings: { notifications: { directMessages: state.enabled } } } };
  if (url.startsWith('/rora/main/settings/blocks/relation/')) return { data: { relation: state.relation, blockedByTarget: state.blockedByTarget } };
  throw Error('Unexpected fixture read ' + url);
};
for (const method of ['post','patch','put','delete']) axios[method] = async () => { state.writes++; throw Error('Fixture forbids writes'); };
state.arrive = (id = 'm1', { threadId = 't1', kind = 'dm', body = 'A fixture message', media = null, shared = null } = {}) => {
  state.rows = [{ id: threadId, kind, unreadCount: 1, participantProfiles: [{ id:900002, name:'Fixture Sender', pfp:'/tests/fixtures/sweep225-island-avatar.svg' }],
    lastMessage: { id, senderId:900002, body, visibleAt: new Date().toISOString(), _moderation: { viewerVisibility:'full' },
      meta: { ...(media ? {attachments:[{type:media}]} : {}), ...(shared ? {sharedContent:shared} : {}) } } }];
};
let releaseClaim = () => {};
state.active = id => { releaseClaim(); releaseClaim = id ? activeMainConversation.claim(id) : () => {}; };
state.reset = () => nativeSessionBoundary.reset(null);
export default function Fixture() {
  const navigate=useNavigate(), location=useLocation();
  const [mounted,setMounted]=useState(true), [modal,setModal]=useState(false);
  state.route = path => navigate(path);
  state.unmount = () => setMounted(false);
  state.modal = setModal;
  return <AuthContext.Provider value={{ user:{id:900001}, accountState:{status:'active'} }}>
    {mounted && <MainDmIsland />}
    <main style={{padding:24,paddingTop:180,color:'#fff',background:'#000',minHeight:'100dvh'}}>
      <p data-fixture-route>{location.pathname}{location.search}</p>
      <button onClick={()=>navigate('/main/feed')}>Open fixture Main</button>
      <label>Fixture editor<input aria-label="Fixture editor" /></label>
      {modal && <div role="dialog" aria-modal="true" aria-label="Fixture modal"><button onClick={()=>setModal(false)}>Close fixture modal</button></div>}
    </main>
  </AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);

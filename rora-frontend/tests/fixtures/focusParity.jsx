import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import { useVerse } from '../../src/verseContext.js';
import VerseNav from '../../src/verseNav.jsx';
import blockPayload from '../../src/blocks/blockPayload.js';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { dismissNativeTop, nativeBackGoesBack } from '../../src/platform/backStack.js';
import { fixture } from './focusParityHttp.mjs';
import FocusRecipeLanding from './focusRecipeLanding.jsx';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';

if (!import.meta.env.DEV) throw Error('Fixture only');
nativeSessionBoundary.reset(900001);
blockPayload.focusFixtureProbe = function Probe({ name }) {
  const { emitIntent, routeState } = useVerse();
  fixture.state = routeState;
  if (name === 'leading-panels') return <div style={{ height: 1000 }}>Existing Verse panels</div>;
  return <div data-fixture-origin={name}><h1>Fixture {name}</h1>
    <button onClick={() => emitIntent({ type: 'OPEN_POST_FOCUS', payload: { postId: 9001 } })}>Open fixture post</button>
  </div>;
};
export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  window.focusFixture = { fixture, back: dismissNativeTop, goesBack: nativeBackGoesBack,
    goto: (path, state) => navigate(path, { state }), location };
  return <Routes><Route path="/verse/:verseName/*" element={<VerseNav />} />
    <Route path="/landing/:recipe/*" element={<FocusRecipeLanding />} />
    <Route path="*" element={<button onClick={() => navigate('/verse/fixture-grunge/feed')}>Enter</button>} /></Routes>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><AuthContext.Provider value={{ user: { id: 900001 } }}><App /></AuthContext.Provider></BrowserRouter>);

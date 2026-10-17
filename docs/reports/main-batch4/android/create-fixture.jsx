// Isolated real Create flow. No production adapter, credentials or writes.
import React, { useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { Capacitor } from '@capacitor/core';
import axios from '../../../src/axios.jsx';
import '../../../src/index.css';
import '../../../src/App.css';
import '../../../src/theme/theme.css';
import '../../../src/main/main.css';
import '../../../src/mobile/mobileExperience.css';

const state = window.__create = { requests: [], backgroundClicks: 0, native: location.search.includes('native=android') };
if (state.native) {
  Capacitor.isNativePlatform = () => true;
  Capacitor.getPlatform = () => 'android';
}
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  state.requests.push({ method: config.method, url: config.url });
  if (config.method !== 'get') throw new Error('Mutation forbidden in this fixture');
  return { config, status: 200, statusText: 'OK', headers: {}, data: { enabled: false } };
};
const { default: VerseGenerateFlow } = await import('../../../src/pages/VerseGenerateFlow.jsx');
const { default: useKeyboardInset } = await import('../../../src/main/mobile/useKeyboardInset.js');
function Fixture() {
  const [open, setOpen] = useState(false), [main, setMain] = useState(true);
  const shell = useRef(null);
  const { keyboardOpen } = useKeyboardInset({ targetRef: shell });
  state.leave = () => setMain(false);
  useLayoutEffect(() => {
    if (!main) return;
    const nodes = [document.documentElement, document.body, document.getElementById('root')];
    nodes.forEach(node => node.classList.add('main-shell-viewport-lock'));
    return () => nodes.forEach(node => node.classList.remove('main-shell-viewport-lock'));
  }, [main]);
  if (!main) return <p>Outside Main</p>;
  return <div ref={shell} className="main-shell-root is-phone" data-mobile-keyboard={keyboardOpen ? 'open' : 'closed'}>
    <div className="fixture-background" style={{ background: '#f00', height: '100%' }}>
      <button id="open-create" onClick={() => setOpen(true)}>Open Create</button>
      <button id="background-action" onClick={() => state.backgroundClicks++}>Background action</button>
    </div>
    {open ? <VerseGenerateFlow onClose={() => setOpen(false)} returnFocus={() => document.getElementById('open-create')} /> : null}
  </div>;
}
createRoot(document.getElementById('root')).render(<MemoryRouter><Fixture /></MemoryRouter>);

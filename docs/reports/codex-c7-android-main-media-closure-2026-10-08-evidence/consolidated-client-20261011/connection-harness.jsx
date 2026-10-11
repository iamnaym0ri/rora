import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router';
import AccountStateScreen from '/src/components/AccountStateScreen.jsx';
import '/src/index.css';
import '/src/App.css';
import '/src/theme/theme.css';
import '/src/mobile/mobileExperience.css';

// Disposable component probe only. No AuthProvider, live API or app storage used.
const nativeAdd = window.addEventListener.bind(window);
const nativeRemove = window.removeEventListener.bind(window);
const listeners = {online: new Set(), offline: new Set()};
window.addEventListener = (name, cb, opts) => {
  listeners[name]?.add(cb);
  return nativeAdd(name, cb, opts);
};
window.removeEventListener = (name, cb, opts) => {
  listeners[name]?.delete(cb);
  return nativeRemove(name, cb, opts);
};
let root;
const state = {retries: 0, signouts: 0, mode: 'reject', online: true, release: null};
Object.defineProperty(navigator, 'onLine', {configurable: true, get: () => state.online});
const snapshot = () => ({retries: state.retries, signouts: state.signouts, online: state.online, listeners: Object.fromEntries(Object.entries(listeners).map(([k,v]) => [k,v.size]))});
const retry = async () => {
  state.retries++;
  if (state.mode === 'hold') await new Promise(resolve => {state.release = resolve;});
  if (state.mode === 'reject') throw new Error('isolated retry rejection');
};
window.c7Review = {
  state, snapshot,
  mount(props = {}) {
    root?.unmount();
    root = createRoot(document.getElementById('fixture-root'));
    root.render(<React.StrictMode><MemoryRouter><AccountStateScreen status="backend_unavailable" code="transport_unavailable" onRetry={retry} onSignOut={async () => {state.signouts++;}} {...props}/></MemoryRouter></React.StrictMode>);
  },
  unmount() {root?.unmount(); root = null;},
  online(value) {state.online = value; window.dispatchEvent(new Event(value ? 'online' : 'offline'));},
};
window.c7Review.mount();

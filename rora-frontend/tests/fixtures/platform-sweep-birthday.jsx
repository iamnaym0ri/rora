// Local-only fixture: actual birthday/settings/contact components; no real API.
/* eslint-disable react-refresh/only-export-components -- Standalone local fixture mounted once. */
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router';
import axios from '../../src/axios.jsx';
import { AuthContext } from '../../src/authContext.js';
import { MainContext } from '../../src/main/MainContext.jsx';
import InfoRouteHost from '../../src/pages/legal/InfoRouteHost.jsx';
import { isInfoPath } from '../../src/pages/legal/infoNavigation.js';
import SettingsPage from '../../src/main/settings/SettingsPage.jsx';
import Register from '../../src/pages/Register.jsx';
import RegisterComplete from '../../src/pages/RegisterComplete.jsx';
import BirthdayCompletion from '../../src/pages/auth/BirthdayCompletion.jsx';
import Contact from '../../src/pages/Contact.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/theme/lightRefinements.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) throw Error('Local development fixture only');
const params = new URLSearchParams(location.search), view = params.get('view') || 'settings';
const initialUser = ['signup', 'oauth'].includes(view) ? null
  : { id: 999, username: 'fixture', name: 'Fixture', ...(params.has('required') ? { birthdayRequired: params.get('required') === 'true' } : {}) };
nativeSessionBoundary.reset(initialUser?.id || null);
window.fixtureCalls = []; window.fixtureApplied = []; window.fixturePending = null;
axios.get = async url => {
  window.fixtureCalls.push({ method: 'GET', url });
  if (url === '/rora/main/settings') return { data: { settings: { account: { name: 'Fixture' } } } };
  if (url === '/rora/main/auth/signup/mode') return { data: { mode: 'public' } };
  if (url === '/rora/main/auth/providers') return { data: { providers: {} } };
  return { data: {} };
};
for (const method of ['post', 'patch', 'put', 'delete']) axios[method] = async (url, body) => {
  window.fixtureCalls.push({ method: method.toUpperCase(), url, body });
  if (url === '/rora/main/auth/complete-birthday' && method === 'post') {
    return new Promise((resolve, reject) => { window.fixturePending = { resolve, reject }; });
  }
  throw Error(`Unexpected fixture mutation: ${method} ${url}`);
};
function FixtureRoutes({ location }) {
  return <Routes location={location}>
    <Route path="/contact" element={<Contact />} />
    <Route path="*" element={view === 'settings' ? <SettingsPage /> : view === 'oauth' ? <RegisterComplete /> : <Register />} />
  </Routes>;
}
function Fixture() {
  const location = useLocation();
  const [user, setUser] = useState(initialUser);
  useEffect(() => {
    window.fixtureLocation = location;
    window.fixtureSetRequired = value => setUser(previous => ({ ...previous, birthdayRequired: value }));
    window.fixtureChangeAccount = () => { nativeSessionBoundary.reset(998); setUser({ id: 998, name: 'Other fixture', birthdayRequired: true }); };
  }, [location]);
  const unexpected = () => { throw Error('No session mutation in this fixture'); };
  const auth = { user, legalStatus: { acceptedAll: true }, logout: unexpected, refreshUser: async () => user,
    setAuthedUser: value => { window.fixtureApplied.push(value.id); setUser(value); },
  };
  return <AuthContext.Provider value={auth}><MainContext.Provider value={{ user }}>
    {view === 'completion' ? <>
      {/* AuthProvider keeps its completion form mounted and inert while reading contact. */}
      <div hidden={isInfoPath(location.pathname)} inert={isInfoPath(location.pathname)}><BirthdayCompletion /></div>
      <Routes><Route path="/contact" element={<Contact />} /></Routes>
    </> : <InfoRouteHost><FixtureRoutes /></InfoRouteHost>}
  </MainContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);

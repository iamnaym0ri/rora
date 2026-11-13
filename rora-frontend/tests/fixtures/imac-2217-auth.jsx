// Release 2.2.17 (iMac items 1, 2, 24, 26): the real auth screens with every API request answered by the test.
// Local development origin only; no account is touched.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import axios from '../../src/axios.jsx';
import Login from '../../src/pages/Login.jsx';
import Register from '../../src/pages/Register.jsx';
import RegisterComplete from '../../src/pages/RegisterComplete.jsx';
import ForgotPassword from '../../src/pages/ForgotPassword.jsx';
// The app's own global sheets (main.jsx and App.jsx), so the screens look as they do on the phone.
import '../../src/index.css';
import '../../src/mobile/mobileExperience.css';
import '../../src/App.css';
import '../../src/theme/theme.css';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) {
  throw new Error('Auth fixture requires a local development origin');
}
axios.defaults.baseURL = location.origin;
window.fixtureCalls = [];
const login = async (identifier, password, source) => {
  window.fixtureCalls.push({ login: [identifier, password, source] });
  const mode = window.fixtureLoginMode || 'ok';
  if (mode === 'two_factor') return { twoFactorRequired: true };
  if (mode === 'region') throw Object.assign(new Error('region'), { response: { status: 428, data: { code: 'region_required' } } });
  if (mode === 'fail') throw Object.assign(new Error('fail'), { response: { status: 503, data: {} } });
  return { user: { id: 1 } };
};
const record = name => (...args) => { window.fixtureCalls.push({ [name]: args.length }); };
const view = new URLSearchParams(location.search).get('view') || 'login';
const Screen = { login: Login, signup: Register, complete: RegisterComplete, forgot: ForgotPassword }[view];
createRoot(document.getElementById('root')).render(<BrowserRouter>
  <AuthContext.Provider value={{ user: null, login, verifyTwoFactor: record('verifyTwoFactor'), confirmRegionLogin: record('confirmRegionLogin'), setAuthedUser: record('setAuthedUser') }}>
    <Screen />
  </AuthContext.Provider>
</BrowserRouter>);

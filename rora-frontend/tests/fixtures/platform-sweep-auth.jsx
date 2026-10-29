// Local browser fixture: the real auth screens, with every API request intercepted by the runner.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AuthContext } from '../../src/authContext.js';
import axios from '../../src/axios.jsx';
import Login from '../../src/pages/Login.jsx';
import Register from '../../src/pages/Register.jsx';
import { AUTH_PROVIDER_FLAGS } from '../../src/main/utils/authProviders.js';
import { loadAuthProviderAvailability } from '../../src/main/utils/authProviderAvailability.js';
import '../../src/index.css';
import '../../src/theme/theme.css';

if (!import.meta.env.DEV || !['127.0.0.1', 'localhost'].includes(location.hostname)) {
  throw new Error('Auth fixture requires a local development origin');
}
axios.defaults.baseURL = location.origin;
window.sweepAuthFlags = AUTH_PROVIDER_FLAGS;
loadAuthProviderAvailability().then(() => { window.sweepAuthReady = true; });
const unexpected = () => { throw new Error('Account mutation is outside this fixture'); };
const signup = new URLSearchParams(location.search).get('view') === 'signup';
createRoot(document.getElementById('root')).render(<BrowserRouter>
  <AuthContext.Provider value={{ login: unexpected, verifyTwoFactor: unexpected, setAuthedUser: unexpected }}>
    {signup ? <Register /> : <Login />}
  </AuthContext.Provider>
</BrowserRouter>);

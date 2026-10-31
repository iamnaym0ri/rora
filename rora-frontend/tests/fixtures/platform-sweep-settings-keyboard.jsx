/* eslint-disable react-refresh/only-export-components -- Local actual-component fixture. */
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { AuthContext } from '../../src/authContext.js';
import SettingsLayout from '../../src/main/settings/components/SettingsLayout.jsx';
import SettingsDangerZone from '../../src/main/settings/components/SettingsDangerZone.jsx';
import SettingsLifecycleDialog from '../../src/main/settings/components/SettingsLifecycleDialog.jsx';
import axios from '../../src/axios.jsx';
import { dismissNativeTop, nativeDismissDepth } from '../../src/platform/backStack.js';
import '../../src/index.css';
import '../../src/theme/theme.css';
import '../../src/theme/lightRefinements.css';
import '../../src/main/main.css';
import '../../src/mobile/mobileExperience.css';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
window.fixtureCalls = [];
window.fixtureBack = dismissNativeTop;
window.fixtureDepth = nativeDismissDepth;
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  window.fixtureCalls.push({ method: config.method, url: config.url });
  if (config.method !== 'get') throw Error('This fixture never submits an account action');
  const query = new URLSearchParams(location.search);
  const verses = query.has('transfer') ? [{ verseId: 9998, name: 'Fixture Verse', memberCount: 2 }] : [];
  const data = config.url === '/rora/main/account/deletion'
    ? { pending: null, blockers: verses, willArchive: verses, willErase: [], proofMethod: query.has('code') ? 'email_code' : 'password' }
    : config.url === '/rora/main/verses/9998/transfer-candidates'
      ? { candidates: [{ userId: 9997, displayName: 'Fixture Adult' }] } : null;
  if (!data) throw Error(`Unexpected fixture read: ${config.url}`);
  return { data, status: 200, headers: {}, config };
};
function Fixture() {
  const [mounted, setMounted] = useState(true);
  const [probeOpen, setProbeOpen] = useState(false), [busy, setBusy] = useState(false);
  window.fixtureSetBusy = setBusy;
  window.fixtureUnmount = () => setMounted(false);
  const phone = !new URLSearchParams(location.search).has('desktop');
  return <AuthContext.Provider value={{ user: { id: 999 }, refreshLegalStatus: () => {} }}>
    {mounted ? <SettingsLayout rootClassName={phone ? 'is-phone-settings is-phone-settings-detail' : ''}
      header={<div className="main-settings-head"><div className="main-settings-head-left"><h1 className="main-settings-page-title">Account Lifecycle</h1></div><button type="button">Settings Back</button></div>}
      rail={null}>
      <SettingsDangerZone />
      {new URLSearchParams(location.search).has('probe') ? <>
        <button type="button" onClick={() => setProbeOpen(true)}>Fixture probe</button>
        {probeOpen ? <SettingsLifecycleDialog labelledBy="probe-title" busy={busy} onClose={() => setProbeOpen(false)}>
          <h3 id="probe-title">Fixture busy close policy</h3><input aria-label="Fixture field"/>
          <button type="button" disabled={busy} onClick={() => setProbeOpen(false)}>Fixture close</button>
        </SettingsLifecycleDialog> : null}
      </> : null}
    </SettingsLayout> : <button type="button" onClick={() => setMounted(true)}>Fixture reopen</button>}
  </AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<Fixture />);

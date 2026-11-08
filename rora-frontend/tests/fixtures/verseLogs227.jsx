/* eslint-disable react-refresh/only-export-components */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AuthContext } from '../../src/authContext.js';
import { VerseContext } from '../../src/verseContext.js';
import { resolveVerseActor } from '../../src/commands/verseAuthority.js';
import { CommandPanelVerseLogsSection } from '../../src/blocks/features/commandPanelInsightsSection.jsx';
import axios from '../../src/axios.jsx';
import contract from '../../../docs/reports/platform-sweep-2026-10/server/contracts/verse-post-outcome-log-2026-11-08.3.json';
if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const samples = contract.fixtures.owner;
window.fixture = { calls: [], mode: 'pages' };
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  const f = window.fixture;
  f.calls.push({ url: config.url, params: config.params });
  if (f.defer) await new Promise(resolve => { f.finish = resolve; });
  let sample = samples.ownerReadPostOutcomes;
  if (config.params.kind === 'post_outcomes') {
    sample = f.mode === 'pages' ? samples[config.params.cursor === samples.page1.body.audit.nextCursor ? 'page2'
      : config.params.cursor === samples.page2.body.audit.nextCursor ? 'page3' : 'page1'] : samples[f.mode];
    if (f.overlap && config.params.cursor) sample = { ...sample, body: { audit: { ...sample.body.audit,
      entries: [...samples.page1.body.audit.entries, ...sample.body.audit.entries] } } };
  }
  if (sample.status !== 200) throw Object.assign(Error('fixture refusal'), { response: { status: sample.status, data: sample.body } });
  return { data: sample.body, status: 200, headers: {}, config };
};
function Fixture() {
  const [account, setAccount] = useState(30), [role, setRole] = useState('owner'), [verseId, setVerse] = useState(77);
  window.fixture.depart = () => { setAccount(28); setRole('member'); setVerse(78); };
  const verseActor = resolveVerseActor({ viewerUserId: account, ownerUserId: 30, membership: { role, status: 'active' } });
  return <AuthContext.Provider value={{ user: { id: account } }}><VerseContext.Provider value={{ verseId, verseActor, rawPayload: {} }}>
    <CommandPanelVerseLogsSection />
  </VerseContext.Provider></AuthContext.Provider>;
}
createRoot(document.getElementById('root')).render(<Fixture />);

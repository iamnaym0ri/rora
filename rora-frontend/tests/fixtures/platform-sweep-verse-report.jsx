/* eslint-disable react-refresh/only-export-components -- Synthetic local fixture. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { getActionSheetRegistry } from '../../src/blocks/features/actionSheetBlock.jsx';
import axios from '../../src/axios.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import '../../src/index.css';
import '../../src/verse-channel-hub.css';
import './verse-cp02-prototype.css';

if (!import.meta.env.DEV || location.hostname !== '127.0.0.1') throw Error('Local fixture only');
const type = new URLSearchParams(location.search).get('type') || 'message';
nativeSessionBoundary.reset(999);
window.fixtureCalls = []; window.fixtureUnexpected = []; window.fixtureClosed = 0;
axios.defaults.baseURL = location.origin;
axios.defaults.adapter = async config => {
  if (config.url !== '/verses/901/moderation/reports') {
    window.fixtureUnexpected.push(config.url); throw Error('Unexpected fixture endpoint');
  }
  const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
  window.fixtureCalls.push({ url: config.url, body });
  return new Promise((resolve, reject) => {
    window.fixtureFinish = outcome => {
      const receipt = { childSafety: true, reportId: 'fixture-receipt', status: 'open', available: true };
      const replies = {
        success: [201, receipt], ordinary: [201, { report: { id: 1 }, available: true }],
        ordinaryDuplicate: [200, { report: { id: 1 }, duplicate: true, available: true }],
        missingReceipt: [201, { childSafety: true, available: true }],
        wrongRoute: [201, { report: { id: 1 }, available: true }],
        wrongStatus: [200, receipt], missingStatus: [201, { ...receipt, status: null }],
        unavailable: [200, { available: false }],
      };
      if (replies[outcome]) {
        const [status, data] = replies[outcome]; resolve({ status, data, config, headers: {} });
      } else reject({ response: { status: outcome === 'duplicate' || outcome === 'conflict' ? 409 : Number(outcome) || 503,
        data: { code: outcome === 'duplicate' ? 'report_duplicate' : 'unrelated_error', error: 'PRIVATE_SERVER_DEBUG' } } });
    };
  });
};
const Sheet = getActionSheetRegistry().reportTarget.Component;
const payload = { target_type: type, contextLabel: 'Synthetic target', ...(type === 'message' ? { message_id: '90101', channel_id: 902, room_id: 903 }
  : type === 'post' ? { post_id: 904 } : type === 'user' ? { reported_user_id: 998 }
    : type === 'resource' ? { post_id: 905, context: { surface: 'resource-library' } } : {}) };
function Fixture() {
  const [open, setOpen] = useState(true);
  return <div className="v-sheet" style={{ maxWidth: 640, margin: '16px auto' }}>
    <div className="v-sheet-head"><div className="v-sheet-title">Report fixture</div></div>
    {open ? <Sheet payload={payload} ctx={{ verseId: 901 }} close={() => { window.fixtureClosed++; setOpen(false); }} /> : <p>Closed</p>}
  </div>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><Fixture /></BrowserRouter>);

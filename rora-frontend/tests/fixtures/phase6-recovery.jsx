import React from 'react';
import axios from '../../src/axios.jsx';
axios.defaults.baseURL = location.origin;
import { createRoot } from 'react-dom/client';
import { AuthContext } from '../../src/authContext.js';
import MainComposerOverlay from '../../src/main/composer/MainComposerOverlay.jsx';
import { nativeSessionBoundary } from '../../src/platform/sessionBoundary.js';
import { recoveryStore } from '../../src/platform/browserRecovery.js';
import { createReliableSendController } from '../../src/blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { createBrowserHubRecovery } from '../../src/blocks/features/channel-hub/runtime/send/browserHubRecovery.js';
const account = Number(new URLSearchParams(location.search).get('account') || 701);
nativeSessionBoundary.reset(account);
window.phase6 = { axios, recoveryStore, nativeSessionBoundary, createReliableSendController, createBrowserHubRecovery };
createRoot(document.getElementById('root')).render(<AuthContext.Provider value={{ user: { id: account } }}>
  <MainComposerOverlay open onClose={() => {}} onPublished={() => {}} />
</AuthContext.Provider>);

// Hold only isolated, in-memory responses from the existing actual-component fixture.
import './batch5-round2-engagement.jsx';
import axios from '../../src/axios.jsx';

const held = new Set(['engagement', 'packet', 'publication']);
const pending = new Map();
window.labelFixture = {
  release(key) {
    held.delete(key);
    for (const resolve of pending.get(key) || []) resolve();
    pending.delete(key);
  },
};
const pause = key => held.has(key) ? new Promise(resolve => {
  pending.set(key, [...(pending.get(key) || []), resolve]);
}) : Promise.resolve();
const readFixture = axios.get, patchFixture = axios.patch;
axios.get = async (url, config) => {
  if (url === '/rora/main/verses/engagement') await pause('engagement');
  if (url.endsWith('/packet')) await pause('packet');
  return readFixture(url, config);
};
axios.patch = async (url, body) => {
  if (url.endsWith('/publication')) await pause('publication');
  return patchFixture(url, body);
};

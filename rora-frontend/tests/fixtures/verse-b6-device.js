// Opt-in installed fixture only. A distinct WebView origin protects the owner's
// localStorage/IndexedDB; all API traffic is served in memory, deny by default.
import axios from 'axios';
import data from './verse-b6-device-data.json';
import { installStateSampleControl } from './verse-b6-state-samples.jsx';
if (location.hostname !== 'b6-reader-fixture.local') throw new Error('Fixture requires its isolated origin');
window.__B6_DEVICE_FIXTURE__ = { requests: [], blocked: [] };
installStateSampleControl();
const proof = window.__B6_DEVICE_FIXTURE__;
const publicFixture = location.pathname.startsWith('/showcase/');
if (data.variants.some(v => v.showcase)) {
  const publicControl = document.createElement('button');
  publicControl.textContent = 'Open signed-out gallery fixture';
  publicControl.style.cssText = 'position:fixed;bottom:64px;left:12px;z-index:2147483647;min-height:44px;background:#eee;color:#111';
  publicControl.onclick = () => { location.href = `/showcase/${data.variants.find(v => v.role === 'visitor').slug}`; };
  new MutationObserver(() => {
    if (location.pathname.startsWith('/main/') && !publicControl.isConnected) document.body.append(publicControl);
    else if (!location.pathname.startsWith('/main/')) publicControl.remove();
  }).observe(document.documentElement, { childList:true, subtree:true });
}
// Native touch can advance the isolated clock without inspector mutations.
// Removed immediately after use; never imported by an ordinary build.
const realNow = Date.now.bind(Date);
let elapsed = 0;
Date.now = () => realNow() + elapsed;
const clockControl = document.createElement('button');
clockControl.textContent = 'Advance fixture time 28 minutes';
clockControl.style.cssText = 'position:fixed;bottom:80px;left:12px;z-index:2147483647;min-height:44px;padding:10px;background:#eee;color:#111;border:2px solid #666';
clockControl.addEventListener('click', () => {
  elapsed += 28 * 60 * 1000;
  proof.clock = { advancedMs: elapsed, route: location.pathname + location.search, realTime: realNow(), fixtureTime: Date.now() };
  clockControl.remove();
});
new MutationObserver(() => {
  if (document.querySelector('.rd-phone-menu') && !clockControl.isConnected) {
    // One advance per visit. A Main return resets the control for the next
    // independently captured origin; time itself remains monotonic.
    if (!proof.clockUsedForVisit) { document.body.append(clockControl); proof.clockUsedForVisit = true; }
  } else if (!location.pathname.startsWith('/verse/')) {
    clockControl.remove(); proof.clockUsedForVisit = false;
  }
}).observe(document.documentElement, { childList: true, subtree: true });
const fetchAsset = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  // Serve only the explicit synthetic art inventory through the real native
  // protected-image fetch -> blob controller. This never contacts the API.
  if (url.origin === 'https://api.rorasocial.com' && data.assets?.[url.pathname.slice(1)]) {
    proof.requests.push({ method: 'FIXTURE_ART_BYTES', path: url.pathname });
    return fetchAsset(url.pathname, init);
  }
  // Exercise the real attachment controller's authorized receipt -> bytes ->
  // blob path. Only this isolated origin can serve the synthetic image bytes.
  if (url.origin === location.origin && /\/channel-hub\/messages\/[^/]+\/attachments\/[^/]+\/bytes$/.test(url.pathname)) {
    proof.requests.push({ method:'BYTES', path:url.pathname });
    return fetchAsset('/brand/default-avatar.png', init);
  }
  return url.origin === location.origin ? fetchAsset(input, init) : Promise.reject(new Error('Fixture blocks external fetch'));
};
const open = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function(method, url, ...args) {
  if (new URL(url, location.href).origin !== location.origin) throw new Error('Fixture blocks external XHR');
  return open.call(this, method, url, ...args);
};
window.EventSource = class { close() {} addEventListener() {} removeEventListener() {} };
window.WebSocket = class { close() {} addEventListener() {} removeEventListener() {} };
const joined = data.variants.map(v => ({ verseId: v.id, verse_id: v.id, slug: v.slug, verseType: v.slug, verseKey: v.slug, title: v.name, name: v.name, display_name: v.name, recipe_key: 'reader', isMember: true, isOwner: true, member_count: 4, identity: { displayName: v.name, nativeFontFamily: v.preset ? 'Space Grotesk' : 'Spectral' } }));
axios.defaults.adapter = async config => {
  const path = new URL(config.url, 'https://fixture.invalid').pathname;
  const method = String(config.method || 'get').toUpperCase();
  proof.requests.push({ method, path });
  let response;
  if (/\/verses\/(hub|joined|joined-list)$/.test(path)) response = { status: 200, data: { joined, subaccounts: joined, directory: [], recommended: [], settingsContext: {} } };
  if (path === '/rora/main/verses/metadata') response = { status: 200, data: { metadata: Object.fromEntries(joined.map(v => [v.slug, { ...v, description: 'An isolated collection of essays and letters.', hero: null }])) } };
  if (path === '/rora/main/verses/engagement') response = { status: 200, data: { items: joined.map(v => ({ verseId: v.verseId, counts: { likes: 0, comments: 0, shares: 0 }, viewer: { canLike: false, canComment: false, canShare: false } })) } };
  for (const v of data.variants) {
    const key = path === `/verses/enter/${v.id}` ? `/verses/enter/${v.slug}` : path;
    if (v.responses[key]) response = v.responses[key];
    if(v.channelHub && path.startsWith(`/verses/${v.id}/channel-hub/context/`)) {
      const params = config.params || Object.fromEntries(new URL(config.url, 'https://fixture.invalid').searchParams);
      response = v.responses[`${path}?channelId=${params.channelId || 'verse'}${params.cursor?'&older':''}`];
    }
    if(v.channelHub && path === '/verses/chat/messages') {
      const params = config.params || Object.fromEntries(new URL(config.url, 'https://fixture.invalid').searchParams);
      if(Number(params.verseId) === v.id) {
        if(params.cursor) await new Promise(resolve=>setTimeout(resolve,600));
        response = v.responses[`${path}?verseId=${v.id}&channel_id=${params.channel_id}${params.cursor?'&older':''}`];
      }
    }
  }
  response ||= data.common[path];
  if (publicFixture && path === '/rora/main/me') response = { status:401, data:{authenticated:false} };
  if (method !== 'GET' && !/^\/verses\/enter\/\d+$/.test(path)) response = /\/presence(?:\/|$)/.test(path) || /^\/verses\/\d+\/channels\/\d+\/read$/.test(path) || /\/activity/.test(path) || /\/operational-telemetry\/command-results$/.test(path) || path === '/rora/main/verses/event'
    ? { status: 200, data: { ok: true, presence: { total: 0, members: [] } } }
    : /^\/verses\/\d+\/showcase\/works\/\d+\/view$/.test(path)
      ? { status: 200, data: { ok:true, counted:true, viewCount:17 } }
    : { status: 503, data: { message: 'Writes are disabled in this phone fixture.' } };
  if (!response) { proof.blocked.push(path); response = { status: 200, data: {} }; }
  const result = { ...response, statusText: '', headers: {}, config };
  if (response.status >= 400) throw Object.assign(new Error(response.data.message || 'Fixture request unavailable'), { response: result, config });
  return result;
};
if (!publicFixture) history.replaceState(null, '', '/main/verses');
void import('../../src/main.jsx');

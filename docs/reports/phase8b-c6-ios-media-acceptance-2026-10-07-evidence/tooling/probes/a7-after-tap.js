// After the notification tap: route, the A16's newest messages in DM 2 (ids, media types, visibleAt; no text),
// delivered notifications left, badge, and a range fetch of the newest A16 video (authorized and anonymous).
const api = 'https://api.rorasocial.com';
const t = await fetch(`${api}/rora/main/messages/threads/2`, {credentials: 'include', cache: 'no-store'}).then(r => r.json()).catch(() => null);
const list = t?.messages || t?.payload?.messages || [];
const theirs = list.filter(m => String(m.senderId) === '30').slice(-3).map(m => ({id: m.id, media: (m.attachments || []).map(a => ({type: a.type, size: a.size ?? null})), createdAt: m.createdAt, visibleAt: m.visibleAt ?? null}));
const delivered = await Capacitor.Plugins.PushNotifications.getDeliveredNotifications().catch(() => ({notifications: []}));
const badge = await fetch(`${api}/rora/main/push/badge`, {credentials: 'include', cache: 'no-store'}).then(r => r.json()).catch(() => null);
const c = document.querySelector('.main-messages-center');
const vids = c ? [...c.querySelectorAll('video')] : [];
const last = vids[vids.length - 1];
let range = null;
if (last) { const url = last.currentSrc || last.getAttribute('src'); const one = async creds => { try { const r = await fetch(url, {credentials: creds, cache: 'no-store', headers: {Range: 'bytes=0-1023'}}); const b = await r.arrayBuffer().catch(() => null); return {status: r.status, contentType: r.headers.get('content-type'), bytes: b ? b.byteLength : null}; } catch (e) { return {error: String(e).slice(0, 60)}; } }; range = {authorized: await one('include'), anonymous: await one('omit'), player: {readyState: last.readyState, duration: Number.isFinite(last.duration) ? Math.round(last.duration * 100) / 100 : null, videoWidth: last.videoWidth, videoHeight: last.videoHeight, error: last.error ? last.error.code : null}}; }
const taps = JSON.parse(localStorage.getItem('rora.push.taps.v1') || 'null');
return {at: new Date().toISOString(), path: location.pathname, paneVisible: !!c && getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().height > 100,
  theirsLast: theirs, deliveredLeft: (delivered.notifications || []).length, badge, lastVideo: range,
  tapJournal: taps && Array.isArray(taps.rows) ? {rows: taps.rows.length, states: taps.rows.map(r => r.s)} : null};

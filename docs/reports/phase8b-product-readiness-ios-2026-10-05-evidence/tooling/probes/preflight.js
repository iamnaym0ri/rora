const api = 'https://api.rorasocial.com';
const t0 = performance.now();
const j = async p => { try { const r = await fetch(api + p, {credentials: 'include', cache: 'no-store'}); let b = null; try { b = await r.json(); } catch {} return {s: r.status, b}; } catch (e) { return {s: 0, e: String(e)}; } };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return 'unreadable'; } };
const me = await j('/rora/main/me'); const badgeMs = Math.round(performance.now() - t0);
const badge = await j('/rora/main/push/badge');
const inbox = await j('/rora/main/inbox/v2/unread-count');
const rail = await j('/rora/main/messages/unread-summary');
const caps = await Capacitor.Plugins.RoraDevice.notificationCapabilities().catch(e => String(e));
const perm = await Capacitor.Plugins.PushNotifications.checkPermissions().catch(e => String(e));
const delivered = await Capacitor.Plugins.PushNotifications.getDeliveredNotifications().catch(() => ({notifications: []}));
const owner = read('rora.push.notificationOwner.v1');
const binding = read('rora.push.binding.v1');
const hint = read('rora.push.installation.v1');
const recovery = read('rora.recovery.v1');
const taps = read('rora.push.taps.v1');
const rows = (recovery && recovery.rows) || [];
const now = Date.now();
const shape = o => o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, /id|token|tag|credential|secret|key/i.test(k) ? (v == null ? null : '<present>') : (typeof v === 'object' ? '<object>' : v)])) : o;
return {
  at: new Date().toISOString(), path: location.pathname, online: navigator.onLine, apiReachMs: badgeMs,
  account: me.b && me.b.user ? {id: me.b.user.id, username: me.b.user.username} : me.s,
  pushBadge: badge.b, inboxV2Count: inbox.b, messagesRail: rail.b,
  notificationCapabilities: caps, permission: perm,
  delivered: (delivered.notifications || []).length,
  ownerRecord: owner ? {account: owner.account ?? null, keys: Object.keys(owner)} : null,
  bindingRecord: binding ? {v: binding.v, installationId: binding.installationId ? '<present>' : null, tagPrefix: binding.tag ? String(binding.tag).slice(0, 8) : null} : null,
  installationHint: shape(hint),
  recovery: {rows: rows.length, byType: rows.reduce((m, r) => (m[r.type || 'unknown'] = (m[r.type || 'unknown'] || 0) + 1, m), {}), accounts: [...new Set(rows.map(r => r.account))], oldestAgeMin: rows.length ? Math.round((now - Math.min(...rows.map(r => r.at))) / 60000) : null, unresolvedSubmissions: rows.filter(r => r.type && r.type !== 'draft').map(r => ({type: r.type, ageMin: Math.round((now - r.at) / 60000), status: r.status || null}))},
  tapJournal: Array.isArray(taps) ? taps.length : (taps && taps.entries ? taps.entries.length : (taps ? Object.keys(taps).length : 0)),
  textSize: {inline: document.documentElement.style.webkitTextSizeAdjust, marker: document.documentElement.getAttribute('data-rora-text-scale')},
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches
};

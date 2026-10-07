// Read-only C6 launch probe (iOS track, 7 Oct 2026). GETs only; never calls
// RoraDevice.notificationBindingStatus(); never navigates; prints no message
// text, caption, token or full operation ID (lengths, prefixes and digests only).
const api = 'https://api.rorasocial.com';
const t0 = performance.now();
const j = async p => { try { const r = await fetch(api + p, {credentials: 'include', cache: 'no-store'}); let b = null; try { b = await r.json(); } catch {} return {s: r.status, b}; } catch (e) { return {s: 0, e: String(e)}; } };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return 'unreadable'; } };
const me = await j('/rora/main/me'); const meMs = Math.round(performance.now() - t0);
const badge = await j('/rora/main/push/badge');
const inbox = await j('/rora/main/inbox/v2/unread-count');
const rail = await j('/rora/main/messages/unread-summary');
const caps = await Capacitor.Plugins.RoraDevice.notificationCapabilities().catch(e => String(e));
const perm = await Capacitor.Plugins.PushNotifications.checkPermissions().catch(e => String(e));
const delivered = await Capacitor.Plugins.PushNotifications.getDeliveredNotifications().catch(() => ({notifications: []}));
const binding = read('rora.push.binding.v1');
const recovery = read('rora.recovery.v1');
const taps = read('rora.push.taps.v1');
const rows = (recovery && recovery.rows) || [];
const now = Date.now();
const iso = t => (Number.isFinite(t) ? new Date(t).toISOString() : null);
const fieldsOf = s => (Array.isArray(s?.fields) ? s.fields : Object.entries(s?.fields || {}));
const actionRow = r => {
  const v = r.value || {};
  return {
    key: r.key.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, m => m.slice(0, 8) + '…'),
    rowAt: iso(r.at), account: r.account, v: v.v, opIdPrefix: v.id ? String(v.id).slice(0, 8) : null, opIdChars: v.id ? String(v.id).length : 0,
    actionAt: iso(v.at), attempts: v.attempts, state: v.state, kind: v.kind, endpoint: v.endpoint,
    messageChars: v.message ? String(v.message).length : 0,
    snapshotFormat: v.snapshot?.format,
    fields: fieldsOf(v.snapshot).map(([name, value]) => ({name, valueChars: value == null ? 0 : String(value).length})),
    files: (v.snapshot?.files || []).map(f => ({field: f.field, size: f.size, type: f.type, nameChars: f.name ? String(f.name).length : 0, digestPrefix: f.digest ? String(f.digest).slice(0, 12) : null})),
  };
};
const otherRow = r => ({key: r.key.replace(/:[^:]*$/, m => (m.length > 14 ? ':…' : m)), type: r.type, rowAt: iso(r.at), account: r.account,
  textChars: typeof r.value?.text === 'string' ? r.value.text.length : (typeof r.value === 'string' ? r.value.length : null)});
return {
  at: new Date().toISOString(), path: location.pathname, search: location.search ? '<present>' : '', origin: location.origin,
  online: navigator.onLine, meMs,
  account: me.b && me.b.user ? {id: me.b.user.id, username: me.b.user.username} : me.s,
  pushBadge: badge.b, inboxV2Count: inbox.b, messagesRail: rail.b,
  notificationCapabilities: caps, permission: perm,
  delivered: (delivered.notifications || []).length,
  bindingRecord: binding ? {v: binding.v, installationId: binding.installationId ? '<present>' : null, tagPrefix: binding.tag ? String(binding.tag).slice(0, 8) : null} : null,
  recovery: {
    rows: rows.length, accounts: [...new Set(rows.map(r => r.account))],
    byType: rows.reduce((m, r) => (m[r.type || 'unknown'] = (m[r.type || 'unknown'] || 0) + 1, m), {}),
    actions: rows.filter(r => r.type === 'action').map(actionRow),
    others: rows.filter(r => r.type !== 'action').map(otherRow),
  },
  // rora.push.taps.v1 is {v: 1, rows: [...]} (pushTap.js); the first run of this probe counted its keys (2) by mistake.
  tapJournal: taps && Array.isArray(taps.rows) ? {v: taps.v, rows: taps.rows.length, pending: taps.rows.filter(r => !['handled', 'terminal'].includes(r.s)).length} : (taps ? 'unexpected shape' : 'absent'),
  textSize: {inline: document.documentElement.style.webkitTextSizeAdjust, marker: document.documentElement.getAttribute('data-rora-text-scale')},
  reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
  sessionOpenThread: (() => { try { return sessionStorage.getItem('main.messages.openThreadId'); } catch { return 'unreadable'; } })(),
};

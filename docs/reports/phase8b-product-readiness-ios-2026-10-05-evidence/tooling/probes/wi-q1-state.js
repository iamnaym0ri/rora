// W-I Q1: state, with no native side effect (never notificationBindingStatus). Read-only GETs.
const g = async u => { try { const r = await fetch('https://api.rorasocial.com' + u, {credentials: 'include', cache: 'no-store'}); return {s: r.status, j: await r.json().catch(() => null)}; } catch (e) { return {s: 0, e: String(e)}; } };
const b = await g('/rora/main/push/badge');
const d = await Capacitor.Plugins.PushNotifications.getDeliveredNotifications().catch(() => ({notifications: []}));
const items = (d.notifications || []).map(n => { const r = n.data && n.data.r; const aps = n.data && n.data.aps; return {title: n.title || null, body: n.body || null, v: r ? r.v : 'v1/none', n: r ? r.n : null, s: r ? r.s : null, category: aps && aps.category || null}; });
let owner = null; try { owner = (JSON.parse(localStorage.getItem('rora.push.notificationOwner.v1') || 'null') || {}).account ?? null; } catch {}
return {at: new Date().toISOString(), path: location.pathname + location.search, vis: document.visibilityState, owner, serverBadge: b.j, delivered: items.length, deliveredItems: items.slice(0, 6)};

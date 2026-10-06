// ANDROID_PREFLIGHT for the coordinated Main physical acceptance (runbook Step 0). READ-ONLY: no message, no inbox
// action, no account change. Records: the app's account (/me), push binding and phone-notification state (native),
// network reachability, the recovery store's rows (keys, kinds, ages and action states only — never draft text or
// message bodies): an unsent submission left from an earlier test would show as an "action:" row; the inbox v2
// baseline (counts and the dm:2 row's count/label/ack, no bodies); the Messages unread summary; conversation 2's
// newest message id (for later "after" comparisons). Usage: node preflight-check.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { attach, quiet } from './cdp.mjs';

const OUT = process.argv[2];
const out = { at: new Date().toISOString() };
const s = await attach();
const ev = (expr) => s.eval(expr);
try {
  Object.assign(out, JSON.parse(await ev(`(async () => {
    const api = 'https://api.rorasocial.com/rora/main';
    const get = async (p) => { const r = await fetch(api + p, { credentials: 'include' }); let b = null; try { b = await r.json(); } catch {} return { status: r.status, b }; };
    const me = await get('/me');
    const native = window.Capacitor?.Plugins?.RoraDevice;
    const binding = native ? await native.notificationBindingStatus().catch((e) => ({ error: e.message })) : null;
    const notifications = native ? await native.notificationsEnabled().catch((e) => ({ error: e.message })) : null;
    let recovery = null;
    try {
      const raw = localStorage.getItem('rora.recovery.v1');
      const parsed = raw ? JSON.parse(raw) : { rows: [] };
      recovery = (parsed.rows || []).map((r) => ({ key: r.key, kind: r.kind || null, account: r.account,
        ageMin: Math.round((Date.now() - r.at) / 60000), state: r.value && typeof r.value === 'object' ? (r.value.state ?? null) : null,
        // a draft row's shape only: whether it holds text or files, never what
        draft: r.key.startsWith('draft:') && r.value && typeof r.value === 'object' ? { hasText: Boolean(r.value.text), files: Array.isArray(r.value.files) ? r.value.files.length : 0 } : undefined }));
    } catch (e) { recovery = { error: String(e) }; }
    const inbox = await get('/inbox/v2?filter=all&limit=50');
    const dm2 = (inbox.b?.events || []).find((e) => e.id === 'dm:2') || null;
    const unreadV2 = await get('/inbox/v2/unread-count');
    const msgs = await get('/messages/unread-summary');
    const thread = await get('/messages/threads/2?limit=1');
    const newest = (thread.b?.messages || []).at(-1) || null;
    return JSON.stringify({
      route: location.pathname,
      me: { status: me.status, id: me.b?.user?.id ?? null, username: me.b?.user?.username ?? null },
      binding, notifications, online: navigator.onLine,
      recovery,
      inbox: { status: inbox.status, version: inbox.b?.version ?? null, account: inbox.b?.account ?? null, counts: inbox.b?.counts ?? null, rows: (inbox.b?.events || []).length,
        dm2: dm2 && { unreadCount: dm2.unreadCount, countLabel: dm2.countLabel, status: dm2.status, acknowledged: dm2.acknowledged, activityId: dm2.activityId, title: dm2.conversation?.title, identity: dm2.identityState } },
      unreadCountV2: unreadV2.b, messagesUnread: msgs.b,
      thread2: { status: thread.status, newestId: newest?.id ?? null, newestAt: newest?.createdAt ?? newest?.created_at ?? null, hasMore: thread.b?.pagination?.hasMore ?? null },
      appVersion: navigator.userAgent.match(/Chrome\\/[\\d.]+/)?.[0] || null,
    });
  })()`)));
} catch (err) { out.error = String(err?.stack || err); }
s.close();
out.network = quiet('shell', 'dumpsys', 'connectivity').match(/Active default network: \d+/)?.[0] || null;
out.wifi = (quiet('shell', 'dumpsys', 'wifi').match(/mWifiInfo SSID: [^,]*/)?.[0] || '').replace(/SSID: .*/, 'SSID: (connected)') || null;
out.adbForwards = quiet('forward', '--list').trim().split(/\r?\n/).filter(Boolean).map((l) => l.replace(/^\S+\s+/, ''));
out.adbReverse = quiet('reverse', '--list').trim() || 'none';
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));

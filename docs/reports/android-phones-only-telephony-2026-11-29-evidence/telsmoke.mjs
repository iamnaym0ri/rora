// #2911 A16 smoke after the telephony manifest install (read-only): cold open, Main loads,
// one DM thread opens (no unread, not with account 30), back to the list, Joined feed at the top.
// Prints counts/booleans only (no ids, names or text of other accounts).
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, sleep } from './z9lib.mjs';
import { ADB } from './l04cdp.mjs';
const OUT = process.argv[2];
const r = {};
const save = () => writeFileSync(`${OUT}/smoke.json`, JSON.stringify(r, null, 1));
const sh = (...a) => execFileSync(ADB, ['-s', 'R5GL54K932P', 'shell', ...a], { encoding: 'utf8' }).trim();
let c;
try {
  r.pidBefore = sh('pidof com.rorasocial.app || true') || null;
  if (r.pidBefore) throw new Error('Rora is running: not a cold open');
  r.coldStartAt = new Date().toISOString();
  const am = sh('am', 'start', '-W', '-n', 'com.rorasocial.app/com.rorasocial.trial.MainActivity');
  r.amStart = Object.fromEntries(am.split('\n').filter(l => /^(Status|LaunchState|TotalTime|WaitTime)/.test(l)).map(l => l.split(':').map(s => s.trim())));
  const t0 = Date.now();
  c = await open(`${OUT}/net.json`);
  await c.waitFor(`location.pathname === '/main/feed' && document.querySelectorAll('.main-packet-list article, .main-packet-list [data-post-id]').length > 0`, 30000);
  r.mainLoadedMs = Date.now() - t0;
  r.feed = await c.evaluate(`({ path: location.pathname, title: (document.querySelector('.main-mobile-title') || {}).textContent || null, posts: document.querySelectorAll('.main-packet-list article, .main-packet-list [data-post-id]').length, dock: document.querySelectorAll('button.main-dock-btn').length })`);
  r.accounts = JSON.parse(await c.evaluate(`fetch('https://api.rorasocial.com/rora/main/auth/accounts', { credentials: 'include' }).then(x => x.json()).then(d => JSON.stringify({ n: d.accounts.length, activeIndex: d.accounts.findIndex(a => a.active), has28: d.accounts.some(a => String(a.id ?? a.userId ?? a.user?.id) === '28'), activeIs28: d.accounts.some(a => a.active && String(a.id ?? a.userId ?? a.user?.id) === '28') }))`, { awaitPromise: true }));
  console.log('COLD', JSON.stringify(r.amStart), 'mainLoadedMs', r.mainLoadedMs, JSON.stringify(r.feed), JSON.stringify(r.accounts)); save();

  // Threads from the API: safe = no unread and no member/peer id 30.
  const safeIds = JSON.parse(await c.evaluate(`fetch('https://api.rorasocial.com/rora/main/messages/threads', { credentials: 'include' }).then(x => x.json()).then(d => {
    const list = Array.isArray(d) ? d : (d.threads || d.items || []);
    const has30 = t => /"(?:userId|id|otherUserId|peerId|targetUserId)":\\s*"?30"?[,}]/.test(JSON.stringify(t.members || t.participants || t.peer || t.other || t.otherUser || t.user || t.counterpart || {})) || String(t.otherUserId ?? t.peerUserId ?? '') === '30';
    return JSON.stringify({ n: list.length, keys: Object.keys(list[0] || {}), safe: list.filter(t => !has30(t) && !(Number(t.unread ?? t.unreadCount ?? 0) > 0)).map(t => String(t.id)) });
  })`, { awaitPromise: true }));
  r.threadsApi = { n: safeIds.n, keys: safeIds.keys, safe: safeIds.safe.length };
  console.log('THREADS', JSON.stringify(r.threadsApi)); save();

  if (!c.front()) throw new Error('Rora not in front');
  await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Messages"]')`); await sleep(1500);
  await c.waitFor(`document.querySelector('.main-thread-row[data-message-list-id]')`, 15000); await sleep(1500);
  const safe = JSON.stringify(safeIds.safe);
  const row = `[...document.querySelectorAll('.main-thread-row[data-message-list-id]')].find(x => ${safe}.includes(x.dataset.messageListId) && x.dataset.messageListId !== '2' && !x.querySelector('p.is-unread') && x.getBoundingClientRect().width && x.getBoundingClientRect().bottom < innerHeight - 120)`;
  r.rowFound = await c.evaluate(`!!(${row})`);
  if (!r.rowFound) throw new Error('no safe thread row on screen');
  if (!c.front()) throw new Error('Rora not in front');
  await c.tap(`(${row}).querySelector('.main-thread-row-copy p') || (${row})`);
  await c.waitFor(`(() => { const b = document.querySelector('[aria-label="Back to conversations"]'); if (!b) return false; const q = b.getBoundingClientRect(); return q.width > 0 && b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); })()`, 15000);
  await sleep(3000);
  r.dm = await c.evaluate(`({ open: true, messages: document.querySelectorAll('.main-chat-row').length })`);
  console.log('DM', JSON.stringify(r.dm)); save();
  if (!c.front()) throw new Error('Rora not in front');
  execFileSync(ADB, ['-s', 'R5GL54K932P', 'shell', 'input', 'keyevent', '4']); await sleep(2000);
  r.dmClosed = await c.evaluate(`(() => { const b = document.querySelector('[aria-label="Back to conversations"]'); if (!b) return true; const q = b.getBoundingClientRect(); return !(q.width > 0 && b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2))); })()`);
  if (!c.front()) throw new Error('Rora not in front');
  await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Feed"]')`); await sleep(2000);
  await c.evaluate(`document.querySelector('.main-packet-list')?.scrollTo({ top: 0 }); 1`); await sleep(1500);
  r.end = await c.evaluate(`({ path: location.pathname, title: (document.querySelector('.main-mobile-title') || {}).textContent || null, top: document.querySelector('.main-packet-list')?.scrollTop, dialogs: document.querySelectorAll('dialog[open],[aria-modal="true"]').length })`);
  r.writes = c.log.filter(x => !['GET', 'HEAD', 'OPTIONS'].includes(x.method)).map(x => `${x.method} ${x.path.replace(/\/\d+(?=\/|$)/g, '/<n>')} ${x.status}`);
  r.errors4xx5xx = c.log.filter(x => typeof x.status === 'number' && x.status >= 400).map(x => `${x.method} ${x.path.replace(/\/[0-9a-f-]{8,}|\/\d+(?=\/|$)/gi, '/<id>')} ${x.status}`);
  r.requests = c.log.length;
} catch (error) { r.error = String(error); }
save();
console.log('END', JSON.stringify(r.end), 'dmClosed', r.dmClosed, 'writes', JSON.stringify(r.writes), '4xx/5xx', JSON.stringify(r.errors4xx5xx), 'requests', r.requests, r.error || '');
c?.close();

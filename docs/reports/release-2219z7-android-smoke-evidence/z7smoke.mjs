// 2.2.19z.7 short smoke on the A16 (installed build, account 28), reading only:
// account; the Joined feed (images loaded vs broken over a few screens); /push/state (android availability);
// one DM thread opens (not account 30's thread 2, one without unread); Settings › Legal › Upcoming (r13/r20, 2 Dec).
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, sleep } from './z9lib.mjs';
import { ADB } from './l04cdp.mjs';
const OUT = process.argv[2];
const c = await open(`${OUT}/net.json`);
const result = {};
const save = () => writeFileSync(`${OUT}/smoke.json`, JSON.stringify(result, null, 1));
const back = async () => { if (!c.front()) throw new Error('Rora not in front'); execFileSync(ADB, ['-s', 'R5GL54K932P', 'shell', 'input', 'keyevent', '4']); await sleep(2000); };
const dock = async (label) => { await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="${label}"]')`); await sleep(1500); };
const tapText = async (re, scope = 'button, a') => {
  const el = `[...document.querySelectorAll('${scope}')].find(e => ${re}.test((e.getAttribute('aria-label') || e.textContent).trim()) && e.getBoundingClientRect().width)`;
  await c.waitFor(`!!(${el})`, 10000);
  await c.evaluate(`(${el}).scrollIntoView({ block: 'center' })`); await sleep(500);
  await c.tap(el);
};
const IMGS = `(() => { const list = [...document.querySelectorAll('.main-packet-list img, .main-feed img, main img')];
  const seen = window.__z7imgs || (window.__z7imgs = new Map());
  for (const img of list) { const key = img.currentSrc || img.src; if (!key) continue;
    const state = !img.complete ? 'pending' : img.naturalWidth > 0 ? 'loaded' : 'broken';
    if (seen.get(key) !== 'loaded') seen.set(key, state); }
  const counts = { loaded: 0, broken: 0, pending: 0 }; for (const s of seen.values()) counts[s] += 1; return counts; })()`;
try {
  // Account.
  result.accounts = JSON.parse(await c.evaluate(`fetch('https://api.rorasocial.com/rora/main/auth/accounts', { credentials: 'include' }).then(r => r.json()).then(d => JSON.stringify({ n: d.accounts.length, activeIndex: d.accounts.findIndex(a => a.active) }))`, { awaitPromise: true }));
  await dock('Profile');
  await c.waitFor(`/^\\/profile\\//.test(location.pathname)`, 10000); await sleep(3500);
  result.ownProfileShowsSmoke2219z = await c.evaluate(`document.body.innerText.includes('Smoke 2219z')`);
  console.log('ACCOUNT', JSON.stringify(result.accounts), 'Smoke 2219z on own profile:', result.ownProfileShowsSmoke2219z); save();

  // Joined feed: images over the first few screens, then back to the top.
  await dock('Feed');
  await c.waitFor(`location.pathname === '/main/feed' && document.querySelector('.main-packet-list')`, 15000);
  result.feedTitle = await c.evaluate(`(document.querySelector('.main-mobile-title') || {}).textContent || null`);
  await sleep(6000);
  result.feedTop = await c.evaluate(IMGS);
  for (let i = 0; i < 4; i += 1) {
    await c.evaluate(`(() => { const l = document.querySelector('.main-packet-list'); l.scrollTop += 700; return l.scrollTop; })()`);
    await sleep(3000);
    await c.evaluate(IMGS);
  }
  await sleep(3000);
  result.feedImages = await c.evaluate(IMGS);
  result.feedPosts = await c.evaluate(`document.querySelectorAll('.main-packet-list article, .main-packet-list [data-post-id]').length`);
  await c.evaluate(`document.querySelector('.main-packet-list').scrollTo({ top: 0 }); 1`); await sleep(1500);
  result.mediaErrors = c.log.filter(r => /media|image|avatar|upload|cdn/i.test(r.path) && typeof r.status === 'number' && r.status >= 400).map(r => `${r.method} ${r.path.replace(/[0-9a-f]{16,}/gi, '<ref>')} ${r.status}`);
  console.log('FEED', result.feedTitle, 'top', JSON.stringify(result.feedTop), 'after 4 screens', JSON.stringify(result.feedImages), 'posts', result.feedPosts, 'media errors', JSON.stringify(result.mediaErrors)); save();

  // Push state (what the app reads): availability only.
  result.push = JSON.parse(await c.evaluate(`fetch('https://api.rorasocial.com/rora/main/push/state', { credentials: 'include' }).then(async r => { const d = await r.json(); return JSON.stringify({ status: r.status, keys: Object.keys(d), available: d.available, enabled: d.enabled ?? null }); })`, { awaitPromise: true }));
  console.log('PUSH', JSON.stringify(result.push)); save();

  // One DM thread: not thread 2 (account 30's), none with unread.
  await dock('Messages');
  await c.waitFor(`document.querySelector('.main-thread-row[data-message-list-id]')`, 15000); await sleep(1500);
  const row = `[...document.querySelectorAll('.main-thread-row[data-message-list-id]')].find(r => r.dataset.messageListId !== '2' && !r.querySelector('p.is-unread') && r.getBoundingClientRect().width)`;
  result.threadRows = await c.evaluate(`document.querySelectorAll('.main-thread-row[data-message-list-id]').length`);
  await c.tap(`(${row})?.querySelector('.main-thread-row-copy p') || (${row})`);
  await c.waitFor(`(() => { const b = document.querySelector('[aria-label="Back to conversations"]'); if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 0 && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()`, 15000);
  await sleep(3000);
  result.dm = await c.evaluate(`({ open: true, messages: document.querySelectorAll('.main-chat-row').length, notThread2: !location.search.includes('=2') })`);
  console.log('DM', JSON.stringify(result.dm)); save();
  await back();
  result.dmClosed = await c.evaluate(`(() => { const b = document.querySelector('[aria-label="Back to conversations"]'); if (!b) return true; const r = b.getBoundingClientRect(); return !(r.width > 0 && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))); })()`);

  // Settings › Legal › Terms › Upcoming.
  await dock('Feed');
  await c.tap(`document.querySelector('button.main-mobile-overflow-btn')`); await sleep(1000);
  await tapText('/^settings$/i');
  await c.waitFor(`document.querySelector('.main-settings-rail-btn')`); await sleep(1000);
  const legal = `[...document.querySelectorAll('.main-settings-rail-btn')].find(b => b.textContent.trim() === 'Legal')`;
  await c.evaluate(`(${legal}).scrollIntoView({ block: 'center' })`); await sleep(400); await c.tap(legal); await sleep(1500);
  await tapText('/^Open Terms$/');
  await c.waitFor(`document.querySelector('.legal-section')`, 20000);
  await tapText('/^Upcoming$/', '.info-page-links a');
  await c.waitFor(`(document.querySelector('.info-title-row h1') || {}).textContent === 'Upcoming updates'`, 20000); await sleep(2500);
  result.upcoming = await c.evaluate(`({ path: location.pathname, versions: [...document.querySelectorAll('a')].map(a => a.textContent.trim()).filter(t => /version /i.test(t)),
    takeEffect: (document.querySelector('.info-page').innerText.match(/take effect on (\\d{4}-\\d{2}-\\d{2})/) || [])[1] || null,
    current: [...document.querySelectorAll('p')].map(p => p.innerText).find(t => /apply to you right now/.test(t)) || null })`);
  c.shot(`${OUT}/upcoming.png`);
  console.log('UPCOMING', JSON.stringify(result.upcoming)); save();
  await back(); result.afterBack1 = await c.evaluate(`({ path: location.pathname, settings: (document.querySelector('.main-settings-page-title') || {}).textContent || null })`);
  await back(); await back();
  await dock('Feed');
  await c.evaluate(`document.querySelector('.main-packet-list')?.scrollTo({ top: 0 }); 1`); await sleep(1500);
  result.end = await c.evaluate(`({ path: location.pathname, title: (document.querySelector('.main-mobile-title') || {}).textContent || null, top: document.querySelector('.main-packet-list')?.scrollTop, dialogs: document.querySelectorAll('dialog[open],[aria-modal="true"]').length })`);
  result.all409 = c.log.filter(r => r.status === 409).map(r => `${r.method} ${r.path}`);
  result.errors4xx5xx = c.log.filter(r => typeof r.status === 'number' && r.status >= 400).map(r => `${r.method} ${r.path.replace(/\/[0-9a-f-]{8,}/gi, '/<id>')} ${r.status}`);
  result.requests = c.log.length;
} catch (error) { result.error = String(error); }
save();
console.log('END', JSON.stringify(result.end), 'afterBack1', JSON.stringify(result.afterBack1), '409', JSON.stringify(result.all409), '4xx/5xx', JSON.stringify(result.errors4xx5xx), 'requests', result.requests, result.error || '');
c.close();

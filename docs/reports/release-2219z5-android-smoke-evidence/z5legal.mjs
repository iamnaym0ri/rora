// 2.2.19z.5 smoke on the A16 (installed build, account 28), reading only:
// 1) the account: device accounts (count), the active one's own profile shows 28's "Smoke 2219z" Verse;
// 2) Settings › Legal › Terms (in force), its Upcoming tab (r13 + r20, 2 Dec), both upcoming documents, one Back;
//    then Privacy (in force), one Back. No 409.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { open, sleep } from './z9lib.mjs';
import { ADB } from './l04cdp.mjs';
const OUT = process.argv[2];
const c = await open(`${OUT}/legal-net.json`);
const back = async () => { if (!c.front()) throw new Error('Rora not in front'); execFileSync(ADB, ['-s', 'R5GL54K932P', 'shell', 'input', 'keyevent', '4']); await sleep(2000); };
const PAGE = `({ path: location.pathname + location.search, title: document.querySelector('.info-title-row h1')?.textContent, updated: document.querySelector('.info-updated')?.textContent || null,
  notice: document.querySelector('.info-document-notice')?.innerText || null, tabs: [...document.querySelectorAll('.info-page-links a')].map(a => a.textContent),
  versions: [...document.querySelectorAll('a')].map(a => a.textContent.trim()).filter(t => /version /i.test(t)),
  takeEffect: (document.querySelector('.info-page')?.innerText.match(/take effect on (\\d{4}-\\d{2}-\\d{2})/) || [])[1] || null,
  current: [...document.querySelectorAll('p')].map(p => p.innerText).find(t => /apply to you right now/.test(t)) || null,
  sections: document.querySelectorAll('.legal-section').length })`;
const WHERE = `({ path: location.pathname, reader: !!document.querySelector('.info-page'), settings: document.querySelector('.main-settings-page-title')?.textContent || null })`;
const result = {};
const read = async (key, shot) => {
  await c.waitFor(`document.querySelector('.legal-section') && document.querySelector('.info-title-row h1')`, 20000);
  await sleep(2500);
  result[key] = await c.evaluate(PAGE);
  if (shot) c.shot(`${OUT}/${key}.png`);
  console.log(key, JSON.stringify({ ...result[key], notice: result[key].notice?.slice(0, 200) }));
};
const tapText = async (re) => {
  const el = `[...document.querySelectorAll('button, a')].find(e => ${re}.test((e.getAttribute('aria-label') || e.textContent).trim()) && e.getBoundingClientRect().width)`;
  await c.waitFor(`!!(${el})`, 10000);
  await c.evaluate(`(${el}).scrollIntoView({ block: 'center' })`);
  await sleep(500);
  await c.tap(el);
};
try {
  // The account: how many on the device, and the active one's own profile.
  result.accounts = JSON.parse(await c.evaluate(`fetch('https://api.rorasocial.com/rora/main/auth/accounts', { credentials: 'include' }).then(r => r.json()).then(d => JSON.stringify({ n: d.accounts.length, activeIndex: d.accounts.findIndex(a => a.active) }))`, { awaitPromise: true }));
  await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Profile"]')`);
  await c.waitFor(`/^\\/profile\\//.test(location.pathname)`, 10000);
  await sleep(3500);
  result.ownProfileShowsSmoke2219z = await c.evaluate(`document.body.innerText.includes('Smoke 2219z')`);
  console.log('ACCOUNT', JSON.stringify(result.accounts), 'own profile shows Smoke 2219z:', result.ownProfileShowsSmoke2219z);
  // Settings › Legal.
  await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Feed"]')`);
  await sleep(1500);
  await c.tap(`document.querySelector('button.main-mobile-overflow-btn')`);
  await sleep(1000);
  await c.tap(`[...document.querySelectorAll('button, a')].find(e => /^settings$/i.test(e.textContent.trim()) && e.getBoundingClientRect().width)`);
  await c.waitFor(`document.querySelector('.main-settings-rail-btn')`);
  await sleep(1000);
  const legal = `[...document.querySelectorAll('.main-settings-rail-btn')].find(b => b.textContent.trim() === 'Legal')`;
  await c.evaluate(`(${legal}).scrollIntoView({ block: 'center' })`);
  await sleep(400);
  await c.tap(legal);
  await sleep(1500);
  await tapText('/^Open Terms$/');
  await read('terms', true);
  await tapText('/^Upcoming$/');
  await read('upcoming', true);
  await tapText('/^Terms of Service — version /');
  await read('upcomingTerms', false);
  await tapText('/^Back to the summary$/');
  await read('upcoming2', false);
  await tapText('/^Privacy Policy — version /');
  await read('upcomingPrivacy', true);
  await back();
  result.afterUpcomingBack = await c.evaluate(WHERE);
  console.log('one Back from an upcoming document:', JSON.stringify(result.afterUpcomingBack));
  await tapText('/^Open Privacy$/');
  await read('privacy', true);
  await back();
  result.afterPrivacyBack = await c.evaluate(WHERE);
  console.log('one Back from privacy:', JSON.stringify(result.afterPrivacyBack));
  result.catalog = c.log.filter(r => /legal/.test(r.path)).map(r => `${r.method} ${r.path} ${r.status}`);
  result.all409 = c.log.filter(r => r.status === 409).map(r => `${r.method} ${r.path}`);
  result.errors4xx5xx = c.log.filter(r => typeof r.status === 'number' && r.status >= 400).map(r => `${r.method} ${r.path} ${r.status}`);
  result.requests = c.log.length;
} catch (error) { result.error = String(error); }
writeFileSync(`${OUT}/legal.json`, JSON.stringify(result, null, 1));
console.log('CATALOG', JSON.stringify(result.catalog), '409', JSON.stringify(result.all409), '4xx/5xx', JSON.stringify(result.errors4xx5xx), 'requests', result.requests, result.error || '');
c.close();

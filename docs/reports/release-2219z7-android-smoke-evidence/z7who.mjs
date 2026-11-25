// Read-only identity check: does the active account's own profile show 28's "Smoke 2219z" Verse? Then back to the feed top.
import { connect, sleep } from './l04cdp.mjs';
const c = await connect();
try {
  if (!(await c.evaluate(`location.pathname.startsWith('/profile/')`))) {
    await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Profile"]')`);
    for (let i = 0; i < 50 && !(await c.evaluate(`location.pathname.startsWith('/profile/')`)); i += 1) await sleep(200);
  }
  await sleep(4000);
  const r = await c.evaluate(`({ onOwnProfile: location.pathname.startsWith('/profile/'), smoke: document.body.innerText.includes('Smoke 2219z'), verseCards: document.querySelectorAll('[class*="verse"] h3, [class*="Verse"] h3').length })`);
  const me = await c.evaluate(`fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' }).then(r => r.json()).then(d => Number((d.user || {}).id) === 28)`, { awaitPromise: true });
  console.log('NOW', JSON.stringify({ ...r, meIsId28: me }));
  await c.tap(`document.querySelector('button.main-dock-btn[aria-label^="Feed"]')`);
  await sleep(2000);
  await c.evaluate(`document.querySelector('.main-packet-list')?.scrollTo({ top: 0 }); 1`);
  console.log('BACK', await c.evaluate(`location.pathname`));
} finally { c.close(); }

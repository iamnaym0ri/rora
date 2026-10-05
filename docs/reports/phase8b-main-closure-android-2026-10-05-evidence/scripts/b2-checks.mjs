// Main closure B2 checks on the A16 (debug build, DevTools): the iMac's shared findings as fixed in B2.
//   S2  the Showcase Verse "Artwork" (recipe_key showcase_wall) opens without "Update needed"
//   S1  the phone menu offers "Create on Main" and it opens the Main composer (closed again, nothing posted)
//   S3  another member's profile "…" sheet lists Block and Report (never tapped)
//   S5  one's own profile "…" sheet has no "Delete posts"
//   S4  a mail link and window.open(mailto:) hand over to the phone's mail app; the app page stays where it was
// Reads only Rora's own labels and routes, and which Android activity is in front. Nothing is sent, posted or changed.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT = process.argv[2];
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').split('=')[1] || 'S2,S1,S3,S5,S4';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { started: new Date().toISOString(), checks: {} };
const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => { const m = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'evaluate failed'); return m.result?.result?.value; };
const go = async (path) => { await evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); })()`); };
const sheetLabels = () => evaluate(`JSON.stringify([...document.querySelectorAll('.main-mobile-action-row')].map((b) => b.textContent.trim()))`);
const closeSheet = () => evaluate(`(() => { const c = [...document.querySelectorAll('.main-mobile-action-row.is-cancel')].pop(); if (c) c.click(); return Boolean(c); })()`);
const frontActivity = () => { const d = adb('shell', 'dumpsys', 'activity', 'activities'); const m = d.match(/topResumedActivity=ActivityRecord\{[^ ]+ [^ ]+ ([^ }]+)/) || d.match(/mResumedActivity: ActivityRecord\{[^ ]+ [^ ]+ ([^ }]+)/); return m ? m[1] : 'unknown'; };

try {
  // Leave any Verse through Main first (a Verse's own back handling owns popstate).
  await go('/main/feed'); await sleep(2500);
  if (only.includes('S2')) {
    await go('/verse/artwork'); await sleep(8000);
    out.checks.S2 = JSON.parse(await evaluate(`JSON.stringify({ route: location.pathname, updateNeeded: Boolean(document.querySelector('.rora-verse-update-required-kicker')), showcaseRendered: Boolean(document.querySelector('[class*="showcase"], [data-recipe="showcase_wall"], [class*="sc-"]')) })`));
    await go('/main/feed'); await sleep(2500);
  }
  if (only.includes('S1')) {
    const opened = await evaluate(`(() => { const b = document.querySelector('[aria-label="Open menu"]'); if (b) b.click(); return Boolean(b); })()`);
    await sleep(900);
    const labels = JSON.parse(await sheetLabels());
    const tapped = await evaluate(`(() => { const b = [...document.querySelectorAll('.main-mobile-action-row')].find((x) => x.textContent.trim() === 'Create on Main'); if (b) b.click(); return Boolean(b); })()`);
    await sleep(1800);
    const composer = JSON.parse(await evaluate(`JSON.stringify({ dialogs: [...document.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label') || d.querySelector('h1,h2,h3')?.textContent?.trim() || d.className).slice(0, 4), menuOpen: document.querySelectorAll('.main-mobile-action-row').length > 0 })`));
    // Close it without posting: Escape, then Android Back if still open.
    await evaluate(`document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await sleep(700);
    out.checks.S1 = { menuButton: opened, menuLabels: labels, createTapped: tapped, afterCreate: composer };
  }
  if (only.includes('S3')) {
    out.checks.S3 = {};
    for (const handle of ['iamnaym0ri', 'rora']) {
      await go(`/profile/${handle}`); await sleep(4000);
      const more = await evaluate(`(() => { const b = document.querySelector('.main-profile-mobile-action.is-more'); if (b) b.click(); return Boolean(b); })()`);
      await sleep(900);
      out.checks.S3[handle] = { moreButton: more, sheet: JSON.parse(await sheetLabels()) };
      await closeSheet(); await sleep(500);
    }
  }
  if (only.includes('S5')) {
    await go('/profile/mr.jj'); await sleep(4000);
    const more = await evaluate(`(() => { const b = document.querySelector('.main-profile-mobile-action.is-more'); if (b) b.click(); return Boolean(b); })()`);
    await sleep(900);
    out.checks.S5 = { moreButton: more, sheet: JSON.parse(await sheetLabels()) };
    await closeSheet(); await sleep(500);
  }
  if (only.includes('S4')) {
    await go('/contact'); await sleep(3000);
    const before = frontActivity();
    const clicked = await evaluate(`(() => { const a = document.querySelector('a.contact-email'); if (a) a.click(); return Boolean(a); })()`);
    await sleep(3500);
    const afterLink = frontActivity();
    const routeAfterLink = await evaluate('location.pathname');
    adb('shell', 'input', 'keyevent', '4'); await sleep(2000);
    const backTo = frontActivity();
    // The share sheet's Email path: window.open(mailto:…) through the app's override.
    await evaluate(`window.open('mailto:?subject=' + encodeURIComponent('[8B test] share check') + '&body=' + encodeURIComponent('https://rorasocial.com'))`);
    await sleep(3500);
    const afterOpen = frontActivity();
    const routeAfterOpen = await evaluate('location.pathname');
    adb('shell', 'input', 'keyevent', '4'); await sleep(2000);
    out.checks.S4 = { linkFound: clicked, frontBefore: before, frontAfterLink: afterLink, routeAfterLink, frontAfterBack: backTo, frontAfterWindowOpen: afterOpen, routeAfterWindowOpen: routeAfterOpen, frontAtEnd: frontActivity(), noticeShown: await evaluate(`/cannot be opened/i.test(document.body.innerText)`) };
  }
} catch (error) { out.error = String(error?.message || error); }
out.ended = new Date().toISOString();
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
ws.close();

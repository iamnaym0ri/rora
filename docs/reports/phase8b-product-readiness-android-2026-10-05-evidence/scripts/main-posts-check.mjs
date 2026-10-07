// Durable Main posts on the A16, live (8B product readiness §6 "Main posts must remain reachable").
//
//   1. Publish a Private "[8B test]" Main tweet (Create on Main), close the composer with Done.
//   2. Publish a Private "[8B test]" Main post with a 64x64 blue square (the kind of benign picture the server's
//      publication gate held as uncertain in its own fixture 3471): held or not, the composer must say which.
//   3. Restart the app (force-stop, cold start). Own profile → "…" → Main posts: both posts are listed with their
//      state (the held one "In review"), from GET /rora/main/content/list?authorUserId=30.
//   4. Open the tweet (detail), Back to the list.
//   5. Delete both from the surface (confirm), each answered by the server; GET afterwards 404.
// Private posts: nobody else can see them. Both are fixtures in the ledger and are deleted by step 5.
// Usage: node main-posts-check.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { adb, quiet, attach, sleep, PKG, ACTIVITY } from './cdp.mjs';

const OUT = process.argv[2];
const out = { started: new Date().toISOString(), steps: [], requests: [], created: [] };
let s = null;
const ev = (expr) => s.eval(expr);
const json = (expr) => ev(`JSON.stringify(${expr})`).then((v) => (v == null ? null : JSON.parse(v)));
const until = async (expr, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(`Boolean(${expr})`)) return true; } catch { /* navigating */ } await sleep(150); } return false; };
const click = (js) => ev(`(() => { const el = ${js}; if (!el) return false; el.click(); return true; })()`);
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)} && b.getBoundingClientRect().width > 0)`;

async function connect() {
  s = await attach();
  const bodies = new Map();
  s.on(async (m) => {
    const p = m.params || {};
    if (m.method === 'Network.requestWillBeSent') {
      let u; try { u = new URL(p.request.url); } catch { return; }
      if (p.request.method === 'OPTIONS' || !/\/rora\/main\/content\//.test(u.pathname)) return;
      out.requests.push({ at: new Date().toISOString().slice(11, 23) + 'Z', method: p.request.method, path: u.pathname, query: Object.fromEntries([...u.searchParams].map(([k, v]) => [k, k === 'before' ? `len ${v.length}` : v])) });
    } else if (m.method === 'Network.responseReceived') {
      let u; try { u = new URL(p.response.url); } catch { return; }
      if (/\/rora\/main\/content\/(create|list|\d+)$/.test(u.pathname)) {
        out.requests.push({ at: new Date().toISOString().slice(11, 23) + 'Z', status: p.response.status, path: u.pathname });
        if ((u.pathname.endsWith('/create') && p.response.status === 201) || (u.pathname.endsWith('/list') && p.response.status === 200)) bodies.set(p.requestId, u.pathname);
      }
    } else if (m.method === 'Network.loadingFinished' && bodies.has(p.requestId)) {
      const path = bodies.get(p.requestId); bodies.delete(p.requestId);
      const b = await s.send('Network.getResponseBody', { requestId: p.requestId });
      try {
        const j = JSON.parse(b.result?.body || '{}');
        if (path.endsWith('/create')) out.created.push({ id: j.id ?? null, postType: j.postType ?? null, review: j.review ?? null, authorUserId: j.author?.userId ?? null, media: (j.media || []).length });
        else out.lastList = { count: (j.items || []).length, hasMore: j.hasMore === true, items: (j.items || []).slice(0, 8).map((x) => ({ id: x.id, type: x.postType, mod: x._moderation?.viewerVisibility ?? null, restricted: x.restricted === true, media: (x.media || []).length })) };
      } catch { /* unreadable */ }
    }
  });
  await s.send('Network.enable');
}
const ui = (label) => json(`({
  label: ${JSON.stringify(label)}, route: location.pathname,
  composer: Boolean(document.querySelector('.main-composer-overlay')),
  published: document.querySelector('[data-role="composer-create-published"]')?.textContent?.trim() || null,
  held: document.querySelector('[data-role="composer-create-review"]')?.textContent?.trim() || null,
  surface: (() => { const r = document.querySelector('[data-role="main-posts"]'); if (!r) return null; return {
    view: r.getAttribute('data-view'),
    cards: [...r.querySelectorAll('.main-posts-card')].map((c) => ({ id: c.getAttribute('data-post-id'), state: c.getAttribute('data-state'),
      text: (() => { const t = (c.querySelector('.main-posts-text, p')?.textContent || '').trim(); return t.startsWith('[8B test]') ? t.slice(0, 60) : '(member post, not recorded)'; })(),
      notice: [...c.querySelectorAll('.main-posts-state-label, .main-posts-notice, [class*="state"]')].map((n) => n.textContent.trim()).filter(Boolean).slice(0, 3),
      del: Boolean(c.querySelector('[data-role="main-posts-delete"]')), like: Boolean(c.querySelector('[data-role="main-posts-like"]')) })),
    empty: r.querySelector('[data-role="main-posts-empty"]')?.textContent?.trim() || null,
    title: (r.closest('[role="dialog"]') || document).querySelector('h2, h1')?.textContent?.trim() || null,
  }; })(),
  confirm: (() => { const d = [...document.querySelectorAll('[role="alertdialog"], [role="dialog"]')].filter((x) => /Delete this/.test(x.textContent)).pop(); return d ? { buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean) } : null; })(),
})`);
const step = async (label, extra = {}) => { const x = { at: new Date().toISOString().slice(11, 23) + 'Z', ...(await ui(label)), ...extra }; out.steps.push(x); console.log(JSON.stringify(x)); return x; };

async function publish({ kind, text, picture }) {
  await ev(`(() => { history.pushState({}, '', '/main/feed'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await sleep(2000);
  await click(`document.querySelector('[aria-label="Open menu"]')`); await sleep(900);
  await click(byText('.main-mobile-action-row', 'Create on Main')); await sleep(1800);
  await click(byText('.main-composer-type-switch-btn', kind)); await sleep(600);
  if (picture) {
    out.attach = await ev(`(async () => {
      const input = document.querySelector('.main-composer-overlay input[type="file"]');
      if (!input) return 'no input';
      // As a tap on "Add" does: Rora's chooser opens and the session is captured; only then are files taken.
      input.click();
      await new Promise((r) => setTimeout(r, 500));
      const chooser = Boolean(document.querySelector('[aria-label="Choose attachment"]'));
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const g = c.getContext('2d'); g.fillStyle = '#1d4ed8'; g.fillRect(0, 0, 64, 64);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const dt = new DataTransfer(); dt.items.add(new File([blob], '8b-test-blue-square.png', { type: 'image/png' }));
      input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
      return chooser ? 'attached after the chooser opened' : 'attached (no chooser seen)';
    })()`);
    await sleep(1500);
    out.attachedShown = await ev(`document.querySelectorAll('.main-composer-overlay img[src^="blob:"], .main-composer-overlay .main-composer-media-strip-item').length`);
  }
  await ev(`(() => { const t = document.querySelector('.main-composer-overlay textarea'); if (!t) return false; const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(500);
  for (let i = 0; i < 4 && !(await ev(`Boolean(document.querySelector('select[aria-label="Choose who can see this content"]'))`)); i += 1) {
    await click(byText('.main-composer-nav-btn', 'Next')); await sleep(1200);
  }
  const audience = await ev(`(() => { const s = document.querySelector('select[aria-label="Choose who can see this content"]'); if (!s) return 'no select'; const set = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set; set.call(s, 'private'); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
  await sleep(500);
  await click(byText('.main-composer-nav-btn', 'Publish'));
  await until(`document.querySelector('[data-role="composer-create-published"], [data-role="composer-create-review"]')`, 20000);
  await sleep(800);
  const after = await step(`${kind} published`, { audience });
  // Close the composer the way an author would (Done), so nothing but the server holds the post.
  await click(`[...document.querySelectorAll('.main-composer-overlay button')].find((b) => /^(Done|Close)$/.test(b.textContent.trim()) && b.getBoundingClientRect().width > 0) || document.querySelector('.main-composer-overlay [aria-label="Close composer"]')`);
  await sleep(1200);
  return after;
}

async function openOwnMainPosts() {
  await ev(`(() => { history.pushState({}, '', '/profile/mr.jj'); dispatchEvent(new PopStateEvent('popstate')); })()`);
  await until(`document.querySelector('.main-profile-mobile-action.is-more')`, 15000);
  await sleep(1200);
  await click(`document.querySelector('.main-profile-mobile-action.is-more')`); await sleep(900);
  const items = await json(`[...document.querySelectorAll('.main-mobile-action-row')].map((b) => b.textContent.trim())`);
  await click(byText('.main-mobile-action-row', 'Main posts'));
  await until(`document.querySelector('[data-role="main-posts"] .main-posts-card, [data-role="main-posts-empty"]')`, 15000);
  await sleep(1000);
  return items;
}

try {
  await connect();
  const stamp = new Date().toISOString().slice(11, 19);
  const tweetText = `[8B test] main posts check ${stamp}Z`;
  const postText = `[8B test] held check ${stamp}Z`;
  const cleanupOnly = process.argv.includes('--cleanup-only');
  if (!cleanupOnly && !process.argv.includes('--skip-tweet')) await publish({ kind: 'Tweet', text: tweetText });
  if (!cleanupOnly) await publish({ kind: 'Post', text: postText, picture: true });

  // Restart the app: a cold start must still find both.
  if (!cleanupOnly) {
  s.close();
  quiet('shell', 'am', 'force-stop', PKG);
  await sleep(1500);
  quiet('shell', 'am', 'start', '-n', ACTIVITY);
  await sleep(4000);
  await connect();
  await until(`document.querySelector('.main-mobile-topbar, .main-shell')`, 20000);
  await sleep(2500);
  }
  out.sheetItems = await openOwnMainPosts();
  const listed = await step('Main posts after restart');

  // Detail and back.
  const tweetId = out.created[0]?.id;
  if (tweetId && !cleanupOnly) {
    await click(`document.querySelector('[data-post-id="${tweetId}"] [data-role="main-posts-open"]')`);
    await sleep(1200);
    await step('tweet detail');
    await click(`document.querySelector('[data-role="main-posts-back"]')`);
    await sleep(1000);
    await step('back to list');
  }

  // Delete every "[8B test]" fixture card from the surface (this run's posts and any left by an earlier run),
  // never a member's own post. The confirmation is the dialog that asks "Delete this …?", not the sheet around it.
  out.deletedIds = [];
  for (let i = 0; i < 6; i += 1) {
    const fixtureIds = [...out.created.map((c) => String(c.id)), ...String((process.argv.find((a) => a.startsWith('--delete-ids=')) || '').slice(13)).split(',').filter(Boolean)];
    const target = await ev(`(() => { const ids = ${JSON.stringify(fixtureIds)}; const c = [...document.querySelectorAll('[data-role="main-posts"] .main-posts-card:not(.is-detail)')].find((x) => x.querySelector('[data-role="main-posts-delete"]') && (ids.includes(x.getAttribute('data-post-id')) || (x.querySelector('.main-posts-text, p')?.textContent || '').trim().startsWith('[8B test]'))); return c ? c.getAttribute('data-post-id') : null; })()`);
    if (!target) break;
    await click(`document.querySelector('[data-post-id="${target}"] [data-role="main-posts-delete"]')`); await sleep(1000);
    await step(`confirm delete ${target}`);
    await click(`(() => { const d = [...document.querySelectorAll('[role="alertdialog"], [role="dialog"]')].filter((x) => /Delete this/.test(x.textContent)).pop(); return d ? [...d.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Delete' && b.getBoundingClientRect().width > 0) : null; })()`);
    await until(`!document.querySelector('[data-post-id="${target}"]')`, 8000);
    await sleep(600);
    out.deletedIds.push(Number(target));
    await step(`after delete ${target}`);
  }
  out.after = JSON.parse(await ev(`(async () => { const r = {}; for (const id of ${JSON.stringify([...new Set([...out.created.map((c) => c.id), ...(out.deletedIds || [])].filter(Boolean))])}) r[id] = (await fetch('https://api.rorasocial.com/rora/main/content/' + id, { credentials: 'include' })).status; return JSON.stringify(r); })()`) || '{}');
  out.listedBeforeDelete = listed?.surface?.cards?.map((c) => ({ id: c.id, state: c.state })) || null;
} catch (err) {
  out.error = String(err?.stack || err);
} finally {
  out.ended = new Date().toISOString();
  try { s?.close(); } catch { /* closed */ }
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ created: out.created, sheetItems: out.sheetItems, listedBeforeDelete: out.listedBeforeDelete, lastList: out.lastList, after: out.after, error: out.error || null }, null, 1));
}

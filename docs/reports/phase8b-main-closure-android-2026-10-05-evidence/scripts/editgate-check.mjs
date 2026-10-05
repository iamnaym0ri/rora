// Phase 8B Main closure, A2.3 on the A16: what the app says when an edit (or a create) goes through the publication
// gate, with the owner-approved fixture: one benign "[8B test]" picture post in mr.jj's own aesthetics space,
// deleted at the end.
//   node editgate-check.mjs hub                         self-verse names (no content)
//   node editgate-check.mjs create <verse>              phone composer: generated 64x64 picture + caption, Post
//   node editgate-check.mjs status <verse> <postId>     the author's view of the post's moderation state
//   node editgate-check.mjs edit <verse> <postId>       phone composer edit: caption changed, Save (real gate)
//   node editgate-check.mjs refuse <verse> <postId>     same, the update's answer replaced by 422 content_refused
//                                                       (harness tier: production never sees refused text)
//   node editgate-check.mjs delete <verse> <postId>     the cleanup
// Recorded: request statuses, the answer's `review` and `code` fields, the composer's state and on-screen notices
// (only Rora's own wording and the fixture's own caption). Nothing else on the phone is read.
import { execFileSync } from 'node:child_process';
import { writeFileSync, appendFileSync } from 'node:fs';

const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const PKG = 'com.rorasocial.app';
const OUT_DIR = 'C:/Users/Joshua/AppData/Local/Temp/claude/C--Users-Joshua-projects-rora-android-testing/36af3c69-c49a-4663-9d91-b29b684a8a87/scratchpad/mc/runs';
const API = 'https://api.rorasocial.com';
const [cmd, verse, postId] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString().slice(11, 23) + 'Z';
const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8' });
const result = { cmd, verse: verse || null, postId: postId || null, started: new Date().toISOString(), log: [], answers: [] };
const log = (l) => { const s = `${utc()} ${l}`; result.log.push(s); console.log(s); };

let ws, id = 0, fetchHandler = null; const pending = new Map(); const bodies = new Map();
const send = (method, params = {}) => new Promise((resolve) => { const n = ++id; const t = setTimeout(() => { pending.delete(n); resolve({ error: 'timeout' }); }, 15000); pending.set(n, (m) => { clearTimeout(t); resolve(m); }); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => { const m = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (m.result?.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || 'evaluate failed'); return m.result?.result?.value; };
async function attach() {
  const pid = adb('shell', 'pidof', PKG).trim().split(/\s+/)[0];
  adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch('http://127.0.0.1:9222/json')).json()).find((p) => p.type === 'page' && p.url.startsWith('https://localhost'));
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = async (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    const p = m.params || {};
    if (m.method === 'Network.responseReceived' && /\/verses\/aesthetic\/posts\/(create|update)$/.test(new URL(p.response.url).pathname)) {
      bodies.set(p.requestId, { url: new URL(p.response.url).pathname, status: p.response.status });
    } else if (m.method === 'Network.loadingFinished' && bodies.has(p.requestId)) {
      const meta = bodies.get(p.requestId); bodies.delete(p.requestId);
      const b = await send('Network.getResponseBody', { requestId: p.requestId });
      let j = {}; try { j = JSON.parse(b.result?.body || '{}'); } catch { /* not JSON */ }
      const answer = { at: utc(), path: meta.url, status: meta.status, ok: j.ok ?? null, postId: j.postId ?? j.post?.id ?? null, review: j.review ?? null, code: j.code ?? null };
      result.answers.push(answer); log(`answer ${JSON.stringify(answer)}`);
    } else if (m.method === 'Fetch.requestPaused') {
      const reply = (method, params) => ws.send(JSON.stringify({ id: ++id, method, params }));
      if (fetchHandler) fetchHandler(p, reply); else reply('Fetch.continueRequest', { requestId: p.requestId });
    }
  };
  await send('Network.enable');
  result.pid = pid;
}
const go = (path) => evaluate(`(() => { history.pushState({}, '', ${JSON.stringify(path)}); window.dispatchEvent(new PopStateEvent('popstate')); return location.pathname + location.search; })()`);
const composerState = () => evaluate(`JSON.stringify((() => {
  const c = document.querySelector('[data-role="phone-composer"]');
  const text = (sel) => (c?.querySelector(sel)?.textContent || '').trim() || null;
  return {
    route: location.pathname + location.search,
    open: Boolean(c), state: c?.getAttribute('data-state') || null,
    review: text('[data-role="composer-edit-review"] span'),
    reviewDone: Boolean(c?.querySelector('[data-role="composer-review-done"]')),
    reviewDoneFocused: document.activeElement?.getAttribute?.('data-role') === 'composer-review-done',
    error: text('[data-role="composer-upload-error"] span'),
    retry: Boolean(c?.querySelector('[data-role="composer-retry-all"]')),
    caption: c?.querySelector('[data-role="composer-caption"]')?.value ?? null,
    publishLabel: text('[data-role="composer-publish"]'), publishDisabled: c?.querySelector('[data-role="composer-publish"]')?.disabled ?? null,
  };
})())`);
const setCaption = (text) => evaluate(`(() => { const t = document.querySelector('[data-role="composer-caption"]'); if (!t) return 'no caption field'; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); return 'set'; })()`);
const attachPicture = () => evaluate(`(async () => {
  const input = document.querySelector('[data-role="composer-native-file"]');
  if (!input) return 'no file input';
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); const grad = g.createLinearGradient(0, 0, 64, 0); grad.addColorStop(0, '#ec4899'); grad.addColorStop(1, '#8b5cf6');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const dt = new DataTransfer(); dt.items.add(new File([blob], '8b-test-edit-gate.png', { type: 'image/png' }));
  input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  return 'attached';
})()`);
const tapPublish = () => evaluate(`(() => { const b = document.querySelector('[data-role="composer-publish"]'); if (!b) return 'no publish'; if (b.disabled) return 'disabled'; b.click(); return 'tapped'; })()`);
async function watchComposer(ms) {
  const seen = []; let last = '';
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await composerState();
    if (s !== last) { seen.push(`+${Date.now() - t0}ms ${s}`); last = s; }
    await sleep(250);
  }
  return { timeline: seen, final: JSON.parse(last || 'null') };
}
const hubSelf = () => evaluate(`fetch('${API}/rora/main/verses/hub', { credentials: 'include' }).then(async (r) => { const j = await r.json(); const rows = []; const walk = (o, d) => { if (!o || d > 4) return; if (Array.isArray(o)) { o.forEach((x) => walk(x, d + 1)); return; } if (typeof o === 'object') { if ((o.verseType || o.type) && (o.name || o.slug || o.verseName || o.key)) rows.push({ type: o.verseType || o.type, name: o.verseName || o.slug || o.key || o.name, self: o.isSelf ?? o.self ?? o.selfVerse ?? null, id: o.verseId ?? o.id ?? null }); Object.values(o).forEach((x) => walk(x, d + 1)); } }; walk(j, 0); return JSON.stringify({ status: r.status, topKeys: Object.keys(j || {}).slice(0, 10), rows: rows.slice(0, 20) }); })`);
const postView = () => evaluate(`fetch('${API}/verses/feed/item?' + new URLSearchParams({ postId: ${JSON.stringify(String(postId || ''))}, verseType: 'aesthetics' }), { credentials: 'include' }).then(async (r) => { const j = await r.json().catch(() => ({})); const p = j.post || {}; return JSON.stringify({ status: r.status, id: p.id ?? null, caption: p.caption ?? p.text_content ?? p.textContent ?? null, moderation: p._moderation ?? null, moderationStatus: p.moderation_status ?? p.moderationStatus ?? null }); })`);

try {
  await attach();
  log(`attached pid ${result.pid}`);
  if (cmd === 'hub') {
    result.hub = JSON.parse(await hubSelf());
  } else if (cmd === 'create') {
    const caption = `[8B test] edit gate ${new Date().toISOString().slice(11, 19)}Z`;
    result.caption = caption;
    log(`go ${await go(`/verse/${verse}/compose`)}`); await sleep(3500);
    log(`picture ${await attachPicture()}`); await sleep(1200);
    log(`caption ${await setCaption(caption)}`); await sleep(400);
    log(`publish ${await tapPublish()}`);
    result.watch = await watchComposer(25000);
  } else if (cmd === 'status') {
    result.view = JSON.parse(await postView());
  } else if (cmd === 'edit' || cmd === 'refuse') {
    // --supply-get: the composer's edit load (GET /verses/aesthetic/posts/get) answers 404 for this post on the live
    // server (found 2026-10-05, reported to the server); the load is answered from the author's own feed-item view
    // instead, so the Save still goes to the real gate. Harness-assisted load, real gate answer.
    const supplyGet = process.argv.includes('--supply-get');
    const handlers = [];
    if (supplyGet) {
      const itemText = await evaluate(`fetch('${API}/verses/feed/item?' + new URLSearchParams({ postId: ${JSON.stringify(String(postId))}, verseType: 'aesthetics' }), { credentials: 'include' }).then((r) => r.text())`);
      let item = {}; try { item = JSON.parse(itemText || '{}'); } catch { /* unreadable */ }
      const post = item.post || {};
      result.suppliedGet = { id: post.id ?? null, hasCaption: typeof post.caption === 'string' || typeof post.text_content === 'string', media: Array.isArray(post.media) ? post.media.length : null };
      const body = Buffer.from(JSON.stringify({ ok: true, post: { ...post, caption: post.caption ?? post.text_content ?? post.text ?? '' } })).toString('base64');
      handlers.push((p, reply) => {
        if (/\/verses\/aesthetic\/posts\/get/.test(p.request.url)) {
          log('edit load answered from the feed item (harness)');
          reply('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: 'https://localhost' }, { name: 'Access-Control-Allow-Credentials', value: 'true' }], body });
          return true;
        }
        return false;
      });
    }
    // --answer=held|refused: the update is answered here, before the server, with the gate's exact contract shapes
    // (harness tier; the server proved its own answers on the real stack). Nothing is written.
    const answerMode = cmd === 'refuse' ? 'refused' : (process.argv.find((a) => a.startsWith('--answer=')) || '').split('=')[1] || null;
    if (answerMode) {
      handlers.push((p, reply) => {
        if (!/\/verses\/aesthetic\/posts\/update/.test(p.request.url) || p.request.method !== 'POST') return false;
        const held = answerMode === 'held';
        log(`update answered before the server: ${held ? '200 review in_review' : '422 content_refused'} (harness)`);
        const payload = held
          ? { ok: true, postId: Number(postId), post: { id: Number(postId) }, review: { status: 'in_review', reason: 'uncertain_result' } }
          : { ok: false, error: "This can't be posted because it appears to break Rora's rules.", code: 'content_refused' };
        reply('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: held ? 200 : 422, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: 'https://localhost' }, { name: 'Access-Control-Allow-Credentials', value: 'true' }], body: Buffer.from(JSON.stringify(payload)).toString('base64') });
        return true;
      });
    }
    const patterns = [
      ...(supplyGet ? [{ urlPattern: '*/verses/aesthetic/posts/get*', requestStage: 'Request' }] : []),
      ...(answerMode ? [{ urlPattern: '*/verses/aesthetic/posts/update*', requestStage: 'Request' }] : []),
    ];
    fetchHandler = (p, reply) => {
      for (const handle of handlers) if (handle(p, reply)) return;
      reply('Fetch.continueRequest', { requestId: p.requestId });
    };
    if (patterns.length) await send('Fetch.enable', { patterns });
    // A composer left open on the same URL would not load again: leave it first.
    log(`reset ${await go(`/verse/${verse}/feed`)}`); await sleep(2000);
    log(`go ${await go(`/verse/${verse}/compose?postId=${encodeURIComponent(postId)}`)}`); await sleep(5000);
    const before = JSON.parse(await composerState());
    result.loaded = before;
    const nextCaption = `${before.caption || '[8B test] edit gate'} ${cmd === 'refuse' ? '(refusal check)' : 'retitled'}`;
    result.nextCaption = nextCaption;
    log(`caption ${await setCaption(nextCaption)}`); await sleep(400);
    log(`save ${await tapPublish()}`);
    result.watch = await watchComposer(cmd === 'refuse' ? 6000 : 15000);
    if (cmd === 'refuse') {
      // The same draft cannot be sent again; a change makes Save available.
      result.saveAfterRefusal = JSON.parse(await composerState()).publishDisabled;
      await setCaption(`${nextCaption}.`); await sleep(300);
      result.saveAfterChange = JSON.parse(await composerState()).publishDisabled;
      await send('Fetch.disable');
      // Leave without saving: discard, so the post keeps its real caption.
      await evaluate(`(() => { document.querySelector('[data-role="composer-close"]')?.click(); return true; })()`); await sleep(600);
      result.discard = await evaluate(`(() => { const b = document.querySelector('[data-role="discard-confirm"]'); if (b) { b.click(); return 'discarded'; } return 'no prompt'; })()`);
    }
  } else if (cmd === 'delete') {
    result.delete = await evaluate(`(async () => {
      const csrf = await fetch('${API}/rora/main/csrf', { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } }).then((r) => r.json()).then((j) => String(j?.token || '')).catch(() => '');
      const r = await fetch('${API}/verses/aesthetic/posts/' + encodeURIComponent(${JSON.stringify(String(postId))}) + '?verseType=aesthetics', { method: 'DELETE', credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': csrf } });
      return JSON.stringify({ status: r.status, csrf: Boolean(csrf) });
    })()`);
  } else {
    throw new Error(`unknown command ${cmd}`);
  }
} catch (error) { result.error = String(error?.message || error); log(`ERROR ${result.error}`); }
finally {
  try { await send('Fetch.disable'); } catch { /* closed */ }
  result.ended = new Date().toISOString();
  const out = `${OUT_DIR}/editgate-${cmd}-${result.started.replace(/[:.]/g, '').slice(0, 15)}.json`;
  writeFileSync(out, JSON.stringify(result, null, 1));
  appendFileSync(`${OUT_DIR}/index.txt`, `${result.started} editgate ${cmd} ${result.error ? 'ERROR' : 'done'} ${out}\n`);
  console.log(`saved ${out}`);
  try { ws?.close(); } catch { /* closed */ }
}

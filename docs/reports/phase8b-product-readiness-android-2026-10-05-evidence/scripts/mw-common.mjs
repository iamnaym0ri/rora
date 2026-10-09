// Phase 8B live media window (handoff A2, A3, A5, A6; A7 observed by the server), Android side: the A16 against
// production, helpers shared by mw-case.mjs. Every screen is reached through Rora's own UI (dock, conversation rows,
// contact search), never a harness history entry (7 Oct harness correction). Records Rora's labels, message ids,
// operation id prefixes (8 characters), admission states, timings and media request statuses only: no message text
// other than this harness's own cues, no other member's content, no credentials, no media object keys.
import { adb, attach, sleep, PKG } from './cdp.mjs';
import * as ui from './ui.mjs';

export { adb, sleep, PKG, ui };
// The activity in front (Rora, the photo picker, a share sheet). Reads the whole dump: a grep that stops early
// breaks dumpsys's pipe and can fail the command.
export function topActivity() {
  try { return (/topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities')) || [])[1] || null; } catch { return null; }
}
export const API = 'https://api.rorasocial.com';
export const hhmmss = () => new Date().toISOString().slice(11, 19).replace(/:/g, '');
const fiberKeyRow = (sel, key) => `[...document.querySelectorAll('${sel}')].find((x) => { const f = Object.keys(x).find((k) => k.startsWith('__reactFiber$')); return f && String(x[f]?.key) === ${JSON.stringify(String(key))}; })`;

export function logger(out) {
  out.steps = out.steps || [];
  return (label, data = {}) => {
    const step = { at: new Date().toISOString().slice(11, 23) + 'Z', label, ...data };
    out.steps.push(step);
    console.log(label, JSON.stringify(data));
    return step;
  };
}

// What a request is, for the requests this window measures.
function classify(method, path) {
  if (method === 'POST' && path === '/rora/main/messages/send') return 'send';
  if (method === 'POST' && path === '/rora/main/messages/thread') return 'thread-create';
  if (method === 'GET' && /^\/rora\/main\/messages\/threads\/\d+$/.test(path)) return 'thread';
  if (method === 'GET' && /^\/rora\/main\/actions\/[^/]+\/[^/]+$/.test(path)) return 'operation';
  if (method === 'POST' && /^\/rora\/main\/actions\/[^/]+\/[^/]+\/cancel$/.test(path)) return 'cancel';
  if (method === 'POST' && /^\/rora\/main\/messages\/threads\/\d+\/read$/.test(path)) return 'read';
  if (/^\/media\/v1\//.test(path)) return 'media';
  if (method === 'POST') return 'post';
  return null;
}

const admissionOf = (m) => {
  const mod = m?._moderation;
  if (!mod) return null;
  return { admission: mod.admission ? { state: mod.admission.state || null, since: mod.admission.since || null, reasonCode: mod.admission.reasonCode || null } : null,
    moderationState: mod.moderationState || null, viewerVisibility: mod.viewerVisibility || null };
};
const messageSummary = (m) => ({ id: m?.id ?? null, createdAt: m?.createdAt || null, visibleAt: m?.visibleAt || null, ...admissionOf(m),
  attachments: (m?.attachments || []).map((a) => ({ type: a.type || null, size: a.size ?? null })) });

export class Device {
  constructor(out) { this.out = out; this.net = []; this.reqs = new Map(); this.track = { ids: new Set(), cues: [] }; this.s = null; this.t0 = Date.now(); }
  async connect() {
    this.s = await attach({ start: false });
    this.s.on((m) => { this.onEvent(m).catch(() => {}); });
    await this.s.send('Network.enable', { maxResourceBufferSize: 20000000, maxTotalBufferSize: 80000000 });
    return this;
  }
  close() { try { this.s?.close(); } catch { /* gone */ } this.s = null; }
  ev(expr) { return this.s.eval(expr); }
  ms() { return Date.now() - this.t0; }
  tracks(m) { return this.track.ids.has(String(m?.id)) || this.track.cues.some((c) => String(m?.body || '').startsWith(c)); }
  async onEvent(m) {
    const p = m.params || {};
    if (m.method === 'Network.requestWillBeSent') {
      let u; try { u = new URL(p.request.url); } catch { return; }
      if (!/rorasocial\.com$/.test(u.hostname)) return;
      const kind = classify(p.request.method, u.pathname);
      if (!kind) return;
      const h = Object.fromEntries(Object.entries(p.request.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      const safePath = kind === 'media' ? '/media/v1/o/<object>'
        : kind === 'operation' || kind === 'cancel' ? u.pathname.replace(/(\/actions\/[^/]+\/)[^/]+/, '$1<operation>') : u.pathname;
      const e = { kind, method: p.request.method, path: safePath, at: new Date().toISOString().slice(11, 23) + 'Z', t: this.ms(),
        op: h['idempotency-key'] ? String(h['idempotency-key']).slice(0, 8) : (kind === 'operation' || kind === 'cancel' ? u.pathname.split('/')[5]?.slice(0, 8) : undefined),
        range: h.range || undefined, type: p.type || undefined };
      this.reqs.set(p.requestId, e);
      this.net.push(e);
    } else if (m.method === 'Network.responseReceived') {
      const e = this.reqs.get(p.requestId);
      if (!e) return;
      const h = Object.fromEntries(Object.entries(p.response.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
      Object.assign(e, { status: p.response.status, answeredMs: this.ms() - e.t, serverDate: h.date || undefined,
        contentType: h['content-type'] || undefined, contentRange: h['content-range'] || undefined, contentLength: h['content-length'] || undefined, acceptRanges: h['accept-ranges'] || undefined });
    } else if (m.method === 'Network.loadingFinished') {
      const e = this.reqs.get(p.requestId);
      if (!e) return;
      e.doneMs = this.ms() - e.t;
      e.bytes = p.encodedDataLength;
      if (!['send', 'thread-create', 'thread', 'operation', 'cancel'].includes(e.kind) || !this.s) return;
      const b = await this.s.send('Network.getResponseBody', { requestId: p.requestId });
      let j = null;
      try { j = JSON.parse(b.result?.body || 'null'); } catch { e.summary = 'unparsed'; return; }
      if (e.kind === 'send') { const msg = j && typeof j.payload === 'object' ? j.payload : null; if (msg?.id != null) this.track.ids.add(String(msg.id)); e.summary = msg ? messageSummary(msg) : { keys: Object.keys(j || {}) }; }
      else if (e.kind === 'thread-create') e.summary = { threadId: j?.thread?.id ?? null };
      else if (e.kind === 'thread') e.summary = (j?.messages || []).filter((x) => this.tracks(x)).map(messageSummary);
      else e.summary = { state: j?.state || j?.operation?.state || null, code: j?.code || null, resultId: j?.result?.payload?.id ?? null };
    } else if (m.method === 'Network.loadingFailed') {
      const e = this.reqs.get(p.requestId);
      if (!e) return;
      Object.assign(e, { failed: p.errorText, canceled: p.canceled || undefined, blockedReason: p.blockedReason || undefined, failedMs: this.ms() - e.t });
    }
  }
  netSince(t) { return this.net.filter((e) => e.t >= t); }

  // --- Rora's own navigation ---
  async until(expr, ms = 15000, every = 150) { const t = Date.now(); while (Date.now() - t < ms) { try { if (await this.ev(`Boolean(${expr})`)) return true; } catch { /* rendering */ } await sleep(every); } return false; }
  async openMessages() {
    await this.ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Messages') && x.getBoundingClientRect().width > 0); b?.click(); return Boolean(b); })()`);
    return this.until(`document.querySelector('input[aria-label="Search contacts"]')`, 10000);
  }
  async openThread(id) {
    if (await this.ev(`Boolean(document.querySelector('.main-chat-head')) && Boolean(${fiberKeyRow('.main-thread-row.is-selected', id)})`).catch(() => false)) return 'already open';
    await this.openMessages();
    await this.until(fiberKeyRow('.main-thread-row', id), 10000);
    const r = await this.ev(`(() => { const r = ${fiberKeyRow('.main-thread-row', id)}; if (!r) return 'missing'; r.click(); return 'ok'; })()`);
    await this.until(`(() => { const c = document.querySelector('.main-messages-center'); const b = c && c.getBoundingClientRect(); return b && b.width > 0 && document.querySelector('.main-chat-compose textarea'); })()`, 15000);
    await sleep(1200);
    return r;
  }
  async startDm(username) {
    await this.openMessages();
    await this.ev(`(() => { const i = document.querySelector('input[aria-label="Search contacts"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, ${JSON.stringify(username)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const chip = `[...document.querySelectorAll('.main-contact-chip')].find((b) => b.textContent.trim() === ${JSON.stringify('@' + username)})`;
    if (!(await this.until(chip, 10000))) return { result: 'no contact chip' };
    const t = this.ms();
    await this.ev(`${chip}.click()`);
    await this.until(`document.querySelector('.main-chat-compose textarea')`, 15000);
    await sleep(1500);
    const created = this.netSince(t).find((e) => e.kind === 'thread-create');
    return { result: 'opened', status: created?.status ?? null, threadId: created?.summary?.threadId ?? null };
  }
  // --- composer ---
  async attachViaPicker(pick) {
    const option = `[...document.querySelectorAll('.rora-device-option')].some((x) => /Choose photos or videos/.test(x.textContent))`;
    // The sheet may still be open from an earlier try; the attach button would close it.
    if (!(await this.ev(`Boolean(${option})`))) await this.ev(`document.querySelector('button[aria-label="Attach image or file"]')?.click()`);
    if (!(await this.until(option, 5000))) return { result: 'no sheet' };
    // The sheet slides up: a tap measured before it settles lands beside the option.
    await sleep(1000);
    const pt = JSON.parse(await this.ev(`JSON.stringify((() => { const b = [...document.querySelectorAll('.rora-device-option')].find((x) => /Choose photos or videos/.test(x.textContent)); const r = b.getBoundingClientRect(); return { x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }; })())`));
    adb('shell', 'input', 'tap', String(pt.x), String(pt.y));
    const t = Date.now();
    while (Date.now() - t < 10000 && !/photopicker|MediaProvider|PhotoPicker/i.test(topActivity() || '')) await sleep(300);
    const picker = topActivity();
    if (!/photopicker|MediaProvider|PhotoPicker/i.test(picker || '')) return { result: 'picker not open', top: picker };
    await sleep(1500);
    const tiles = ui.nodes().filter((n) => /(Photo|Video)/.test(n['content-desc'] || '') && n.w > 100 && n.h > 100);
    const tile = tiles.find(pick);
    if (!tile) { ui.cleanup(); return { result: 'tile not found', tilesToday: tiles.filter((n) => /Oct 7, 2026/.test(n['content-desc'] || '')).map((n) => n['content-desc']) }; }
    ui.tap(tile);
    await sleep(900);
    const add = (await ui.waitFor((n) => /^(Add|Done)\b/.test(n.text || ''), 4000))[0];
    if (add) ui.tap(add);
    ui.cleanup();
    await this.until(`document.querySelector('.main-chat-compose-files button[aria-label^="Remove"]')`, 10000);
    return { result: 'attached', tile: tile['content-desc'], confirm: add ? add.text : 'single tap', files: await this.ev(`[...document.querySelectorAll('.main-chat-compose-files button[aria-label^="Remove"]')].length`) };
  }
  async typeAndSend(text, { realTap = false } = {}) {
    await this.ev(`(() => { const t = document.querySelector('.main-chat-compose textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, ${JSON.stringify(text)}); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(250);
    const t = this.ms();
    if (realTap) {
      const pt = JSON.parse(await this.ev(`JSON.stringify((() => { const r = document.querySelector('.main-chat-send-btn').getBoundingClientRect(); return { x: Math.round((r.left + r.width / 2) * devicePixelRatio), y: Math.round((r.top + r.height / 2) * devicePixelRatio) }; })())`));
      adb('shell', 'input', 'tap', String(pt.x), String(pt.y));
    } else await this.ev(`document.querySelector('.main-chat-send-btn')?.click()`);
    return t;
  }
  // The rows of this harness's cue (own rows only): state, Rora's status line, the media as shown.
  rows(cue) {
    return this.ev(`JSON.stringify([...document.querySelectorAll('.main-messages-center .main-chat-row.is-self')].filter((r) => (r.querySelector('.main-chat-text')?.textContent || '').trim().startsWith(${JSON.stringify(cue)})).map((r) => {
      const w = r.parentElement; const f = w && Object.keys(w).find((k) => k.startsWith('__reactFiber$')); const key = f ? String(w[f]?.key || '') : '';
      const img = r.querySelector('.main-chat-attachment-link.is-image img');
      const vid = r.querySelector('.main-chat-attachment-video video');
      const chip = r.querySelector('span.main-chat-attachment-link.is-file');
      return { id: key.replace(/^wrap-/, ''), caption: (r.querySelector('.main-chat-text')?.textContent || '').trim().slice(0, 60), state: r.classList.contains('is-failed') ? 'failed' : r.classList.contains('is-pending') ? 'pending' : 'sent',
        failLabel: (r.querySelector('.main-chat-row-failed')?.textContent || '').trim() || undefined,
        status: r.querySelector('.main-chat-row-status')?.textContent || undefined,
        media: img ? ('picture ' + (img.complete && img.naturalWidth > 0 ? 'shown ' + img.naturalWidth + 'x' + img.naturalHeight : 'loading') + (/^blob:/.test(img.currentSrc || img.src) ? ' (blob)' : ''))
          : vid ? ('video ' + (vid.getAttribute('data-media-state') || '') + ' rs' + vid.readyState + (vid.error ? ' err' + vid.error.code : '') + (vid.duration > 0 ? ' ' + vid.duration.toFixed(1) + 's' : ''))
          : chip ? 'plain chip' : (r.querySelector('.main-chat-media') ? 'other' : 'none') };
    }))`).then((x) => JSON.parse(x));
  }
  // Samples the cue's rows until `done(rows)` or the timeout; logs every change with ms since `t0` (the send tap).
  async watch(cue, t0, { done = () => false, timeoutMs = 60000, every = 150, log }) {
    let last = ''; const timeline = []; const t = Date.now();
    while (Date.now() - t < timeoutMs) {
      let rows;
      try { rows = await this.rows(cue); } catch { await sleep(every); continue; }
      const key = JSON.stringify(rows);
      if (key !== last) { const entry = { atMs: this.ms() - t0, rows }; timeline.push(entry); log?.('row', entry); last = key; }
      if (done(rows)) break;
      await sleep(every);
    }
    return timeline;
  }
  async serverCopies(threadId, cue) {
    return JSON.parse(await this.ev(`(async () => { const j = await (await fetch('${API}/rora/main/messages/threads/${threadId}?limit=30', { credentials: 'include' })).json(); return JSON.stringify((j.messages || []).filter((m) => String(m.body || '').startsWith(${JSON.stringify(cue)}))); })()`)).map(messageSummary);
  }
}

// Force-stop and relaunch Rora (app data kept), then a fresh session.
export async function restartRora(dev) {
  dev.close();
  adb('shell', 'am', 'force-stop', PKG);
  await sleep(800);
  adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1');
  await sleep(2500);
  await dev.connect();
  await dev.until(`[...document.querySelectorAll('button[aria-label="Feed"]')].some((b) => b.getBoundingClientRect().width > 0)`, 25000);
  await sleep(1500);
}

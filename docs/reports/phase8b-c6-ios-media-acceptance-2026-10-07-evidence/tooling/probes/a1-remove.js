// A1 (iOS, 7 Oct 2026): recover the stuck operation 779e7900 through the real cancel route.
// Gate: account 28, the C5 row present, and the live status still `operation_not_found`
// (anything else is reported and nothing is tapped). Navigation and the removal go only
// through the app's own controls. Prints no message text, caption or full operation id:
// lengths, prefixes, digests and in-page hash equality only. The temporary request
// wrapper records method, path, status and the `state`/`code` of action routes, and is
// removed before returning.
const api = 'https://api.rorasocial.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { const t = performance.now(); while (performance.now() - t < ms) { const v = fn(); if (v) return v; await sleep(120); } return null; };
const iso = () => new Date().toISOString();
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
const readJson = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const rows = () => (readJson('rora.recovery.v1')?.rows || []);
const legacy = () => rows().find(r => Number(r.account) === 28 && r.key === 'action:message:main:2') || null;
const draft2 = () => rows().find(r => Number(r.account) === 28 && r.key === 'draft:message:main:2') || null;
const redact = p => p.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, m => m.slice(0, 8) + '…');
const statusOf = async id => { const r = await fetch(`${api}/rora/main/actions/main_message/${id}`, {credentials: 'include', cache: 'no-store'}); let b = null; try { b = await r.json(); } catch {} return {at: iso(), http: r.status, code: b?.code ?? null, state: b?.state ?? null, committed: b?.committed ?? null}; };
const out = {probe: 'a1-remove', startedAt: iso(), steps: []};
const step = (name, extra = {}) => out.steps.push({name, at: iso(), path: location.pathname, idx: history.state ? history.state.idx : null, ...extra});

// --- gate and before
const me = await fetch(`${api}/rora/main/me`, {credentials: 'include', cache: 'no-store'}).then(r => r.json()).catch(() => null);
if (me?.user?.id !== 28) return {...out, stop: 'not account 28'};
const row0 = legacy();
if (!row0) return {...out, stop: 'no saved C5 row action:message:main:2'};
const v0 = row0.value || {};
const opId = String(v0.id || '');
const fields0 = Array.isArray(v0.snapshot?.fields) ? Object.fromEntries(v0.snapshot.fields) : (v0.snapshot?.fields || {});
const caption = String(fields0.text || '');
const captionHash = await sha(caption.trim());
const f0 = (v0.snapshot?.files || [])[0] || {};
out.before = {rowAt: new Date(row0.at).toISOString(), opIdPrefix: opId.slice(0, 8), opIdChars: opId.length, attempts: v0.attempts, state: v0.state,
  textChars: caption.length, file: {type: f0.type, size: f0.size, digestPrefix: f0.digest ? String(f0.digest).slice(0, 12) : null},
  draft2TextChars: (() => { const d = draft2(); return d ? String(d.value?.text || '').length : null; })()};
out.statusBefore = await statusOf(opId);
if (!(out.statusBefore.http === 404 && out.statusBefore.code === 'operation_not_found')) {
  return {...out, stop: 'live status is not operation_not_found: following the contract, nothing tapped'};
}

// --- temporary request recording (removed in finally)
const calls = [];
const origOpen = XMLHttpRequest.prototype.open, origSend = XMLHttpRequest.prototype.send, origFetch = window.fetch;
const note = (m, url, status, body) => {
  try {
    const p = new URL(url, location.href).pathname;
    const entry = {at: iso(), m: String(m).toUpperCase(), p: redact(p), status};
    if (/^\/rora\/main\/actions\//.test(p) && body) { try { const j = typeof body === 'string' ? JSON.parse(body) : body; entry.state = j?.state ?? null; entry.code = j?.code ?? null; entry.committed = j?.committed ?? null; } catch {} }
    calls.push(entry);
  } catch {}
};
XMLHttpRequest.prototype.open = function (m, url, ...rest) { this.__a1 = {m, url}; return origOpen.call(this, m, url, ...rest); };
XMLHttpRequest.prototype.send = function (...args) { const x = this; try { x.addEventListener('loadend', () => note(x.__a1?.m || '?', x.__a1?.url || '', x.status, /\/rora\/main\/actions\//.test(String(x.__a1?.url || '')) ? x.responseText : null)); } catch {} return origSend.apply(this, args); };
window.fetch = async function (input, init = {}) {
  const url = typeof input === 'string' ? input : input?.url; const m = init?.method || input?.method || 'GET';
  const res = await origFetch.apply(this, arguments);
  try { const body = /\/rora\/main\/actions\//.test(String(url)) ? await res.clone().text() : null; note(m, url, res.status, body); } catch {}
  return res;
};
const failedRows = () => [...document.querySelectorAll('.main-messages-center article.main-chat-row.is-failed, article.main-chat-row.is-failed')].filter((e, i, a) => a.indexOf(e) === i);
const labelWords = ['Not confirmed', 'Pick the same file again to finish sending, or remove it.', 'Not sent', 'Sending', 'Retry limit reached', 'Check again', 'Tap to try again'];
try {
  // --- open DM 2 through the app
  const dock = [...document.querySelectorAll('.main-dock-btn')].find(b => /^Messages/.test(b.getAttribute('aria-label') || ''));
  if (!dock) throw new Error('no Messages dock button');
  dock.click();
  const candidates = await until(() => { const c = [...document.querySelectorAll('button,[role=button],a')].filter(e => /^hack3r/.test((e.getAttribute('aria-label') || e.textContent || '').trim()) && e.getBoundingClientRect().height > 30); return c.length ? c : null; });
  step('messagesList', {dm2Rows: candidates ? candidates.length : 0});
  if (!candidates || candidates.length !== 1) throw new Error('DM 2 row not found exactly once');
  candidates[0].click();
  const failed = await until(() => { const f = failedRows(); return f.length ? f : null; }, 10000);
  await sleep(800);
  const msgRowsBefore = document.querySelectorAll('.main-messages-center [data-message-id]').length;
  const newestBefore = [...document.querySelectorAll('.main-messages-center [data-message-id]')].map(e => Number(e.getAttribute('data-message-id'))).filter(Number.isFinite).sort((a, b) => b - a)[0] ?? null;
  const fr = failedRows();
  step('dm2Open', {failedRows: fr.length, msgRowsLoaded: msgRowsBefore, newestMessageId: newestBefore,
    rowLabels: fr[0] ? labelWords.filter(w => (fr[0].innerText || '').includes(w)) : [],
    rowCaptionMatches: fr[0] ? (fr[0].innerText || '').includes(caption.trim()) : null,
    composerChars: (document.querySelector('textarea[aria-label="Message"]')?.value || '').length});
  if (fr.length !== 1) throw new Error('expected exactly one stopped row in DM 2');
  const row = fr[0];
  // --- its actions: select the row (tap), open "Message actions", choose Remove, confirm
  row.click(); await sleep(400);
  const trigger = await until(() => row.querySelector('summary[aria-label="Message actions"]'), 3000);
  if (!trigger) throw new Error('no Message actions trigger on the row');
  trigger.click(); await sleep(400);
  const items = [...row.querySelectorAll('[role=menuitem]')].map(b => (b.textContent || '').trim()).filter(Boolean);
  const remove = [...row.querySelectorAll('button[role=menuitem].is-danger')].find(b => (b.textContent || '').trim() === 'Remove from this phone');
  step('actionsMenu', {items});
  if (!remove) throw new Error('no "Remove from this phone" item');
  remove.click(); await sleep(400);
  const confirm = await until(() => row.isConnected && row.querySelector('button[aria-label="Confirm: Remove from this phone"]'), 3000);
  if (!confirm) throw new Error('no confirm item');
  out.removeConfirmedAt = iso();
  confirm.click();
  const gone = await until(() => failedRows().length === 0 && calls.some(c => /\/cancel$/.test(c.p)), 12000);
  await sleep(1500);
  step('afterRemove', {rowGone: failedRows().length === 0, cancelSeen: !!gone});
  // --- after
  const composer = document.querySelector('textarea[aria-label="Message"]');
  const composerText = String(composer?.value || '');
  const d2 = draft2();
  const msgRowsAfter = document.querySelectorAll('.main-messages-center [data-message-id]').length;
  const newestAfter = [...document.querySelectorAll('.main-messages-center [data-message-id]')].map(e => Number(e.getAttribute('data-message-id'))).filter(Number.isFinite).sort((a, b) => b - a)[0] ?? null;
  out.after = {
    journalRowPresent: !!legacy(),
    composerChars: composerText.length, composerEqualsCaption: (await sha(composerText.trim())) === captionHash,
    draft2TextChars: d2 ? String(d2.value?.text || '').length : null, draft2EqualsCaption: d2 ? (await sha(String(d2.value?.text || '').trim())) === captionHash : null,
    msgRowsLoaded: msgRowsAfter, newestMessageId: newestAfter,
    toastWords: ['This message had already been sent.', 'Removed from this phone. If Rora already received it, it will still appear.'].filter(w => (document.body.innerText || '').includes(w)),
  };
} catch (e) { out.error = String(e && e.message || e); }
finally {
  XMLHttpRequest.prototype.open = origOpen; XMLHttpRequest.prototype.send = origSend; window.fetch = origFetch;
  out.instrumentationRestored = XMLHttpRequest.prototype.open === origOpen && XMLHttpRequest.prototype.send === origSend && window.fetch === origFetch;
}
out.statusAfter = await statusOf(opId);
out.requests = {actions: calls.filter(c => /^\/rora\/main\/actions\//.test(c.p)), nonGet: calls.filter(c => c.m !== 'GET').map(c => `${c.m} ${c.p} ${c.status}`),
  messageSends: calls.filter(c => /\/messages\/send/.test(c.p)).length};
out.finishedAt = iso();
return out;

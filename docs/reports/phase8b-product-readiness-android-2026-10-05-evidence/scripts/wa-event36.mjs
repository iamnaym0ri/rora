// W-A step 4: the old friend request event:36 as the server and the inbox present it (state fields and Rora's own
// buttons only; no event text). Read-only. Usage: node wa-event36.mjs <out.json> <label>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { attach } from './cdp.mjs';
const [OUT, LABEL] = process.argv.slice(2);
const log = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { steps: [] };
const s = await attach();
const r = JSON.parse(await s.eval(`(async () => {
  const j = await (await fetch('https://api.rorasocial.com/rora/main/inbox/v2?filter=all&limit=50', { credentials: 'include' })).json();
  const e = (j.events || []).find((x) => x.id === 'event:36') || null;
  const pick = e && Object.fromEntries(['id', 'itemKind', 'event_type', 'bucket', 'status', 'unread', 'is_read', 'read', 'actionable', 'acknowledged', 'identity'].filter((k) => k in e).map((k) => [k, e[k]]));
  const rows = [...document.querySelectorAll('.main-inbox-overlay.is-visible .main-inbox-row')].filter((x) => /currently unavailable/.test(x.textContent || ''));
  return JSON.stringify({ at: new Date().toISOString(), counts: j.counts, event36: pick, actionKeys: e ? Object.keys(e.action_payload || {}) : null, actions: e && Array.isArray(e.action_payload?.actions) ? e.action_payload.actions.map((a) => (typeof a === 'string' ? a : a?.type || a?.id || a?.action || '?')) : null,
    ui: rows.map((x) => ({ unread: x.classList.contains('is-unread'), actionable: x.classList.contains('is-actionable'), buttons: [...x.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') || b.textContent.trim()).filter(Boolean) })) });
})()`));
log.steps.push({ label: LABEL, ...r });
writeFileSync(OUT, JSON.stringify(log, null, 1));
console.log(JSON.stringify({ label: LABEL, ...r }, null, 1));
s.close();

// W-I: the iPhone's own inbox UI, opened and closed without any action (loading reads nothing). App must be in front, not in a conversation.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const btn = [...document.querySelectorAll('button[aria-label]')].find(b => /inbox/i.test(b.getAttribute('aria-label')) && b.getBoundingClientRect().top < 160);
if (!btn) return {err: 'no inbox button', path: location.pathname};
const label = btn.getAttribute('aria-label');
btn.click();
let panel = null;
for (let i = 0; i < 40; i++) { await sleep(200); panel = document.querySelector('.main-inbox-overlay'); if (panel && panel.querySelectorAll('.main-inbox-row-slot').length > 0) break; }
await sleep(300);
const slots = panel ? [...panel.querySelectorAll('.main-inbox-row-slot')] : [];
const rows = slots.map(s => ({text: (s.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80), pic: !!s.querySelector('img')}));
const dm = rows.filter(r => /new message|No new messages|Conversation activity/.test(r.text));
const tabs = panel ? [...panel.querySelectorAll('[role=tab]')].map(t => ({t: t.textContent.trim().replace(/\s+/g, ' '), sel: t.getAttribute('aria-selected')})) : [];
const close = panel && [...panel.querySelectorAll('button')].find(b => /close/i.test((b.getAttribute('aria-label') || '') + b.textContent));
if (close) { close.click(); await sleep(600); }
return {at: new Date().toISOString(), button: label, rows: rows.length, dmRows: dm.length, dm, someone: panel ? /Someone/.test(panel.textContent) : null, tabs};

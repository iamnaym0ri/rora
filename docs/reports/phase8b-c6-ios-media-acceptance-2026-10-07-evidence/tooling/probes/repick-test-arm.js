// DIAGNOSTIC harness (temporary; removed by repick-test-disarm.js). Two buttons, no network:
//  A: exactly C6's repickFilesFor input: detached, referenced only by its own onchange closure.
//  B: the same, but appended to the document (hidden) until the picker answers.
// After the click each one churns throwaway allocations for 25 s (encourages a collection while
// the picker prepares the video). Logs only counts, types, sizes and timing to window.__rpt.log.
if (window.__rpt) return {armed: true, already: true};
const R = window.__rpt = {log: [], root: null, churn: null};
const iso = () => new Date().toISOString();
const churn = label => {
  clearInterval(R.churn); const until = Date.now() + 25000; let rounds = 0;
  R.churn = setInterval(() => { if (Date.now() > until) { clearInterval(R.churn); R.log.push({k: 'churn-done', label, rounds, at: iso()}); return; }
    for (let i = 0; i < 8; i++) { let junk = new Array(250000).fill(rounds + i); junk = null; } rounds++; }, 100);
};
const accept = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov';
const pick = attached => {
  const label = attached ? 'B-attached' : 'A-detached';
  const input = document.createElement('input');
  input.type = 'file'; input.multiple = true; input.accept = accept;
  if (attached) { input.hidden = true; document.body.appendChild(input); }
  input.onchange = () => { R.log.push({k: 'change', label, at: iso(), files: input.files ? input.files.length : null, types: input.files ? [...input.files].map(f => f.type) : null, sizes: input.files ? [...input.files].map(f => f.size) : null}); if (attached) input.remove(); status(); };
  input.addEventListener('cancel', () => { R.log.push({k: 'cancel', label, at: iso()}); if (attached) input.remove(); status(); });
  R.log.push({k: 'click', label, at: iso()}); status();
  input.click();
  churn(label);
};
const box = document.createElement('div');
box.setAttribute('style', 'position:fixed;left:12px;right:12px;top:110px;z-index:2147483647;background:#111;color:#fff;border:2px solid #f5a623;border-radius:12px;padding:12px;font:15px -apple-system,sans-serif');
box.innerHTML = '<div style="font-weight:700;margin-bottom:8px">iMac TEST (no sending)</div>';
const mk = (text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('style', 'display:block;width:100%;margin:6px 0;padding:12px;font-size:16px;border-radius:8px;border:0;background:#f5a623;color:#000'); b.addEventListener('click', fn); box.appendChild(b); };
mk('TEST A: pick (like Rora today)', () => pick(false));
mk('TEST B: pick (fixed way)', () => pick(true));
const line = document.createElement('div'); line.setAttribute('style', 'margin-top:6px;font-size:14px'); box.appendChild(line);
const status = () => { const last = R.log.filter(e => e.k === 'change' || e.k === 'cancel').slice(-2).map(e => `${e.label}: ${e.k}${e.files ? ' ' + e.files + ' file' : ''}`).join(' · '); line.textContent = last || 'waiting'; };
document.body.appendChild(box); R.root = box; status();
return {armed: true, at: iso()};

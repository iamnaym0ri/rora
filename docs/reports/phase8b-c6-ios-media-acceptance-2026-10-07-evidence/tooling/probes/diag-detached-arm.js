// DIAGNOSTIC (temporary; removed by diag-detached-disarm.js): logs file inputs clicked while
// detached from the document, and HOLDS a reference to them (this changes the behaviour under
// test: it keeps the element alive). Logs only counts, types, sizes and timing.
if (window.__diag) return {armed: true, already: true};
const D = window.__diag = {log: [], inputs: [], origClick: HTMLInputElement.prototype.click};
const iso = () => new Date().toISOString();
HTMLInputElement.prototype.click = function (...args) {
  try {
    if (this.type === 'file') {
      const el = this; const rec = {at: iso(), connected: el.isConnected, multiple: el.multiple, acceptTypes: (el.accept || '').split(',').length, hasOnchange: typeof el.onchange === 'function'};
      D.log.push({k: 'click', ...rec});
      if (!el.isConnected) {
        D.inputs.push(el);
        el.addEventListener('change', () => D.log.push({k: 'change', at: iso(), files: el.files ? el.files.length : null, types: el.files ? [...el.files].map(f => f.type) : null, sizes: el.files ? [...el.files].map(f => f.size) : null}));
        el.addEventListener('cancel', () => D.log.push({k: 'cancel', at: iso()}));
        el.addEventListener('input', () => D.log.push({k: 'input', at: iso()}));
      }
    }
  } catch {}
  return D.origClick.apply(this, args);
};
return {armed: true, at: iso()};

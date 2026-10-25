// Explicit CP-00 fixture entry only. Native taps change synthetic routing or
// the same text-size signal declared by iOS; no system setting is changed.
const variants = ['night-margins', 'reading-room-0', 'broadsheet-0', 'foundry-switchboard', 'gallery-promenade-whitecube-owner-v2'];
const selected = new URLSearchParams(location.search).get('cp00') || variants[0];
window.__CP00_PARITY_FIXTURE__ = { selected, work: new URLSearchParams(location.search).get('work') === '9001' };
const toolbar = document.createElement('aside');
toolbar.setAttribute('aria-label', 'CP00 fixture controls');
toolbar.style.cssText = 'position:fixed;bottom:72px;left:8px;right:8px;z-index:2147483647;display:flex;gap:4px;background:#eee;color:#111;padding:4px';
for (const percent of [100, 130, 200]) {
  const button = document.createElement('button');
  button.textContent = `${percent}%`;
  button.setAttribute('aria-label', `Fixture ${percent}%`);
  button.style.cssText = 'min-height:44px;flex:1;font:12px sans-serif;color:#111;background:#fff;border:1px solid #555';
  button.onclick = () => { document.documentElement.style.webkitTextSizeAdjust = `${percent}%`; };
  toolbar.append(button);
}
const next = document.createElement('button');
next.textContent = 'Next fixture';
next.style.cssText = 'min-height:44px;flex:1;font:12px sans-serif;color:#111;background:#fff;border:1px solid #555';
next.onclick = () => { location.href = `/?cp00=${variants[(variants.indexOf(selected) + 1) % variants.length]}`; };
toolbar.append(next);
document.body.append(toolbar);

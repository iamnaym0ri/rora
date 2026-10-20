// Read-only: find the profile's scroll owner and non-interactive start points inside the pull root.
const root = document.querySelector('.main-profile-section');
const owners = []; for (let n = root; n; n = n.parentElement) { const s = getComputedStyle(n); if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight) owners.push({ cls: String(n.className).slice(0, 80), scrollTop: n.scrollTop, h: n.clientHeight, sh: n.scrollHeight }); }
const pts = [];
for (const y of [130, 150, 170, 250, 300, 400, 470, 520, 560, 600]) for (const x of [30, 120, 207, 300, 390]) {
  const e = document.elementFromPoint(x, y); if (!e) continue;
  pts.push({ x, y, inRoot: root.contains(e), interactive: !!e.closest('input,textarea,button,a,[role="dialog"],[role=button],[role=tab],.main-profile-comments-compact'), el: e.tagName + '.' + String(e.className).slice(0, 50) });
}
return { classes: String(root.className), docScroll: document.scrollingElement?.scrollTop, owners, safe: pts.filter(p => p.inRoot && !p.interactive) };

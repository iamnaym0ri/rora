// Read-only survey of tappable controls and the activity dots.
const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const r4 = e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
const buttons = [...document.querySelectorAll('button,[role=button],[role=tab],a')].filter(vis).slice(0, 80).map(e => ({ tag: e.tagName, role: e.getAttribute('role'), aria: e.getAttribute('aria-label'), expanded: e.getAttribute('aria-expanded'), text: (e.innerText || '').trim().slice(0, 40), cls: String(e.className).slice(0, 80), rect: r4(e) }));
const dots = [...document.querySelectorAll('[class*=dot],[class*=Dot]')].filter(vis).slice(0, 40).map(e => ({ cls: String(e.className).slice(0, 100), bg: getComputedStyle(e).backgroundColor, rect: r4(e), label: (e.closest('button,[role=tab],li,[class*=row]')?.innerText || '').trim().slice(0, 50) }));
return { path: location.pathname, scrollY, docH: document.documentElement.scrollHeight, buttons, dots };

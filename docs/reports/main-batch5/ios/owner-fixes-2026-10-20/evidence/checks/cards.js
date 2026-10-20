// Read-only: profile verse cards — title text, font, comments toggle state and comments title.
const r4 = e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
const cards = [...document.querySelectorAll('.main-profile-verse-preview-btn')].map(btn => {
  let card = btn; for (let i = 0; i < 12 && card && !card.querySelector('[aria-label$=" comments"][aria-expanded], button[aria-label^="Expand "]'); i++) card = card.parentElement;
  const name = (btn.getAttribute('aria-label') || '').replace(/^Preview Verse: /, '');
  const titles = card ? [...card.querySelectorAll('*')].filter(e => e.children.length === 0 && (e.textContent || '').trim() && /title|name|heading|native/i.test(String(e.className) + ' ' + String(e.parentElement?.className))).slice(0, 6).map(e => ({ text: e.textContent.trim().slice(0, 50), cls: String(e.className).slice(0, 60), font: getComputedStyle(e).fontFamily.slice(0, 60), rect: r4(e) })) : [];
  const toggle = card?.querySelector('button[aria-expanded][aria-label$="comments"], button[aria-expanded][aria-label$="comment"]');
  const compTitle = card ? [...card.querySelectorAll('[class*=comments] [class*=title], [class*=comments-title], [class*=comment-title]')].map(e => ({ text: e.textContent.trim().slice(0, 60), font: getComputedStyle(e).fontFamily.slice(0, 50) })).slice(0, 3) : [];
  return { name, cardCls: card ? String(card.className).slice(0, 70) : null, rect: card ? r4(card) : null, titles, toggle: toggle ? { label: toggle.getAttribute('aria-label'), expanded: toggle.getAttribute('aria-expanded') } : null, compTitle };
});
const root = document.querySelector('.main-profile-section');
return { at: new Date().toISOString(), path: location.pathname, rootScrollTop: root?.scrollTop, count: cards.length, aestheticCards: cards.filter(c => /aesthetic/i.test(c.name + c.titles.map(t => t.text).join(' '))).map(c => c.name), cards };

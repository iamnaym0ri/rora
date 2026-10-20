// Read-only: the card-tap detail sheet's structure (order of hero, description, actions), counts, hero image.
const s = document.querySelector('.main-verses-mobile-detail-sheet'); if (!s) return { open: false };
const r4 = e => (r => [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)])(e.getBoundingClientRect());
const hero = s.querySelector('.main-verses-mobile-detail-hero'), desc = s.querySelector('.main-verses-mobile-detail-desc'), acts = s.querySelector('.main-verses-mobile-detail-actions');
const dlg = s.closest('[role=dialog]');
return { open: true, dialogLabel: dlg?.getAttribute('aria-label'), title: (dlg?.querySelector('h1,h2,h3,[class*=title]')?.textContent || '').trim(),
  titleFont: dlg?.querySelector('h1,h2,h3,[class*=title]') ? getComputedStyle(dlg.querySelector('h1,h2,h3,[class*=title]')).fontFamily : null,
  hero: hero ? { rect: r4(hero), bg: getComputedStyle(hero).backgroundImage.slice(0, 140), radius: getComputedStyle(hero).borderRadius } : null,
  desc: desc ? { rect: r4(desc), text: desc.textContent.trim().slice(0, 80) } : null,
  actions: acts ? { rect: r4(acts), buttons: [...acts.querySelectorAll('button,a')].map(b => ({ aria: b.getAttribute('aria-label'), text: (b.innerText || '').trim(), rect: r4(b) })) } : null,
  order: hero && desc && acts ? (r4(hero)[1] < r4(desc)[1] && r4(desc)[1] < r4(acts)[1]) : null,
  numbers: (s.innerText.match(/\b\d+\b/g) || []), countLike: /\b\d+\s*(likes?|members?|comments?|shares?|posts?)\b/i.test(s.innerText), text: s.innerText.replace(/\s+/g, ' ').slice(0, 220) };

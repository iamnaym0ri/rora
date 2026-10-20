// Read-only: each profile verse card's title and comments title (text, font family, classes) and comment open state.
const out = [...document.querySelectorAll('.main-profile-verse-title-overlay h3')].map(h3 => {
  let card = h3; while (card && !card.querySelector('.main-profile-comments-title h4')) card = card.parentElement;
  const h4 = card?.querySelector('.main-profile-comments-title h4'), wrap = card?.querySelector('.main-profile-verse-comments');
  const tog = card?.querySelector('button[aria-expanded][aria-label$="comments"],button[aria-expanded][aria-label$="comment"]');
  const r = h3.getBoundingClientRect();
  return { title: h3.textContent.trim(), titleFont: getComputedStyle(h3).fontFamily, titleCls: String(h3.className), commentsTitle: h4?.textContent.trim(),
    commentsTitleFont: h4 ? getComputedStyle(h4.querySelector('*') || h4).fontFamily : null, open: wrap?.classList.contains('is-open') ?? null, expanded: tog?.getAttribute('aria-expanded'), y: Math.round(r.y) };
});
return { at: new Date().toISOString(), path: location.pathname, count: out.length, out };

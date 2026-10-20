const r = document.querySelector('.main-profile-section');
return { at: new Date().toISOString(), scrollTop: r.scrollTop, max: r.scrollHeight - r.clientHeight, ready: r.classList.contains('is-pull-ready'), overscroll: getComputedStyle(r).overscrollBehaviorY, cls: String(r.className) };

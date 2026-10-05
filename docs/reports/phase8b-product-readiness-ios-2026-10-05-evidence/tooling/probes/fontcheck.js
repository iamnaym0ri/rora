const sleep = ms => new Promise(r => setTimeout(r, ms));
history.pushState({}, '', '/profile/iamnaym0ri'); dispatchEvent(new PopStateEvent('popstate')); await sleep(2200);
const root = document.documentElement;
const pick = sel => { const e = document.querySelector(sel); return e ? parseFloat(getComputedStyle(e).fontSize) : null; };
const p = document.createElement('div'); p.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;font-size:16px;line-height:1;'; p.textContent = 'M'; root.appendChild(p); const probe = p.getBoundingClientRect().height; p.remove();
return {at: new Date().toISOString(), inline: root.style.webkitTextSizeAdjust, marker: root.getAttribute('data-rora-text-scale'), cssVar: root.style.getPropertyValue('--rora-text-scale'), probePx: probe,
  dockLabelPx: pick('.main-dock button span, .main-mobile-dock button span'), profileNamePx: pick('.main-profile-section h1, .main-profile-section h2'), bodyPx: parseFloat(getComputedStyle(document.body).fontSize)};

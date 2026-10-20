if (window.__ownerFixesHeroStop) window.__ownerFixesHeroStop();
const tr = window.__ownerFixesHeroTrace; delete window.__ownerFixesHeroStop; delete window.__ownerFixesHeroTrace;
const items = tr ? [...tr.seen.values()].sort((a, b) => a.t - b.t) : [];
const stand = items.filter(i => i.src && (/\/assets\/(grunge|tech|anime|car)[^/]*\.(jpe?g|gif)/i.test(i.src) || /^(capacitor|https?):\/\/app\.rorasocial\.com\/assets\//.test(i.src)));
return { routes: tr ? tr.routes : [], items, standIns: stand, cleaned: !('__ownerFixesHeroTrace' in window) };

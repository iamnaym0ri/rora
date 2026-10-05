const root = document.documentElement;
const nav = performance.getEntriesByType('navigation')[0];
const fcp = performance.getEntriesByName('first-contentful-paint')[0];
return {at: new Date().toISOString(), path: location.pathname, inline: root.style.webkitTextSizeAdjust, attr: root.getAttribute('data-rora-text-scale'),
  events: (window.__rts || 'not armed (new page)'), sinceNavStartMs: Math.round(performance.now()), fcpMs: fcp ? Math.round(fcp.startTime) : null,
  domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : null};

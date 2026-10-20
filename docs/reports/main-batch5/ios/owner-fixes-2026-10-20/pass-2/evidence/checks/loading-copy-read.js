if (window.__ownerFixesLoadStop) window.__ownerFixesLoadStop();
const s = window.__ownerFixesLoad || null; delete window.__ownerFixesLoad; delete window.__ownerFixesLoadStop;
return { seen: s, cleaned: !('__ownerFixesLoad' in window), path: location.pathname };

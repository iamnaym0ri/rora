if (window.__ownerFixesAnchorStop) window.__ownerFixesAnchorStop();
const tr = window.__ownerFixesAnchor; delete window.__ownerFixesAnchor; delete window.__ownerFixesAnchorStop;
return { trace: tr || null, cleaned: !('__ownerFixesAnchor' in window) };

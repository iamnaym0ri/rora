if (window.__ownerFixesNameStop) window.__ownerFixesNameStop();
const tr = window.__ownerFixesNameTrace; delete window.__ownerFixesNameStop; delete window.__ownerFixesNameTrace;
return { routes: tr ? tr.routes : [], items: tr ? [...tr.seen.values()].sort((a, b) => a.t - b.t) : [], cleaned: !('__ownerFixesNameTrace' in window) };

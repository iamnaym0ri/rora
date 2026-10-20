// Stop the temporary sampler, return its trace and remove every trace of it from the page.
if (window.__ownerFixesPullStop) window.__ownerFixesPullStop();
const trace = window.__ownerFixesPullTrace || null;
delete window.__ownerFixesPullStop; delete window.__ownerFixesPullTrace;
return { trace, cleaned: !('__ownerFixesPullTrace' in window) && !('__ownerFixesPullStop' in window) };

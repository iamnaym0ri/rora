if (window.__rtsHandler) removeEventListener('rora:text-scale', window.__rtsHandler);
const n = (window.__rts || []).length; delete window.__rtsHandler; delete window.__rts;
return {disarmed: true, eventsSeen: n};

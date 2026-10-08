// Temporary: records rora:text-scale events (removed by ts-disarm.js).
if (!window.__rtsHandler) { window.__rts = []; window.__rtsHandler = e => window.__rts.push({t: new Date().toISOString(), detail: e.detail ?? null}); addEventListener('rora:text-scale', window.__rtsHandler); }
return {armed: true, events: window.__rts.length};

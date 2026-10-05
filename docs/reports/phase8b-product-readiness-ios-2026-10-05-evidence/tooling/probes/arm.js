window.__rts = window.__rts || [];
if (!window.__rtsArmed) { window.__rtsArmed = true; addEventListener('rora:text-scale', () => window.__rts.push(new Date().toISOString())); }
return {armed: true, events: window.__rts.length};

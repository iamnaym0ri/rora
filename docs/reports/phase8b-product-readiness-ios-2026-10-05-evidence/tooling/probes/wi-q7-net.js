// W-I Q7: does the app reach the API right now (validates an induced network fault)?
const t = performance.now();
try { const r = await fetch('https://api.rorasocial.com/rora/main/push/badge', {credentials: 'include', cache: 'no-store'}); return {at: new Date().toISOString(), onLine: navigator.onLine, reached: true, status: r.status, ms: Math.round(performance.now() - t)}; }
catch (e) { return {at: new Date().toISOString(), onLine: navigator.onLine, reached: false, error: String(e), ms: Math.round(performance.now() - t)}; }

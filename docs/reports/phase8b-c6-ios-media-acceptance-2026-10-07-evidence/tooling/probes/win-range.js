// A5 on the iPhone: for the released videos in the open conversation, an authorized
// range fetch (session cookie) and an anonymous one (no credentials). Reads 1 KiB.
const vids = [...document.querySelectorAll('.main-messages-center video')].map(v => v.currentSrc || v.getAttribute('src')).filter(Boolean);
const uniq = [...new Set(vids)].slice(-4);
const res = [];
for (const url of uniq) {
  const one = async creds => { try { const r = await fetch(url, {credentials: creds, cache: 'no-store', headers: {Range: 'bytes=0-1023'}}); const b = await r.arrayBuffer().catch(() => null); return {status: r.status, contentRange: r.headers.get('content-range'), contentType: r.headers.get('content-type'), bytes: b ? b.byteLength : null}; } catch (e) { return {error: String(e).slice(0, 80)}; } };
  res.push({path: new URL(url).pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, m => m.slice(0, 8) + '…').slice(0, 80), authorized: await one('include'), anonymous: await one('omit')});
}
const players = [...document.querySelectorAll('.main-messages-center video')].map(v => ({readyState: v.readyState, duration: Number.isFinite(v.duration) ? Math.round(v.duration * 100) / 100 : null, videoWidth: v.videoWidth, videoHeight: v.videoHeight, error: v.error ? v.error.code : null}));
return {at: new Date().toISOString(), videos: uniq.length, results: res, players};

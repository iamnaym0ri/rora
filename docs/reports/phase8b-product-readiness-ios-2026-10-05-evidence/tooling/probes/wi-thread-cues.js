// W-I: cue cardinality in the 28<->30 thread (GET has no read side effect). Set RUN before use. Not during the re-alert quiet period.
const RUN = '__RUN__';
const r = await fetch('https://api.rorasocial.com/rora/main/messages/threads/2?limit=60', {credentials: 'include', cache: 'no-store'});
const j = await r.json(); const ms = j.messages || [];
const cues = {}; for (const x of ms) { const t = String(x.body || x.text || ''); const m = t.match(new RegExp('\\[8B test\\] ' + RUN + ' ([0-9A-Za-z-]+)')); if (m) cues[m[1]] = (cues[m[1]] || 0) + 1; }
return {at: new Date().toISOString(), s: r.status, n: ms.length, compositeCursor: String((j.pagination && j.pagination.nextBefore) || '').includes('|'), cues};

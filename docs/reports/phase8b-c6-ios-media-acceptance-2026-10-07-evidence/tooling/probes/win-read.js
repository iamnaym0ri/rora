// Reads the recorder's events (no message text is ever recorded).
const W = window.__win; if (!W) return {error: 'not armed'};
return {at: new Date().toISOString(), path: location.pathname, picked: W.picked.length, events: W.events.slice(-200)};

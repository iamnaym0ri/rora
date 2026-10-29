// Web Inspector async body. Read-only: hashes and shapes, never draft content.
const digest = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text ?? '')))).map(x => x.toString(16).padStart(2, '0')).join('');
const raw = localStorage.getItem('rora.recovery.v1');
const journal = raw ? JSON.parse(raw) : null;
const rows = await Promise.all((journal?.rows || []).map(async row => ({
  account: row.account, key: row.key, type: row.type, at: row.at,
  state: row.value?.state || null, valueHash: await digest(JSON.stringify(row.value)),
  rowHash: await digest(JSON.stringify(row)),
  textChars: typeof row.value === 'string' ? row.value.length : typeof row.value?.text === 'string' ? row.value.text.length : null,
  files: Array.isArray(row.value?.files) ? row.value.files.length : 0,
})));
const databases = await indexedDB.databases();
let durable = { present: false };
if (databases.some(db => db.name === 'rora.recovery.durable.v1')) {
  const db = await new Promise((resolve, reject) => { const q = indexedDB.open('rora.recovery.durable.v1'); q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); q.onupgradeneeded = () => q.transaction.abort(); });
  try {
    const saved = await new Promise((resolve, reject) => { const tx = db.transaction('journal', 'readonly'); const q = tx.objectStore('journal').get('current'); q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); });
    durable = { present: true, recordPresent: Boolean(saved), matchesWorking: saved?.raw === raw, hash: await digest(saved?.raw) };
  } finally { db.close(); }
}
const push = {};
for (const key of Object.keys(localStorage).filter(k => k.startsWith('rora.push.'))) push[key] = await digest(localStorage.getItem(key));
const response = await fetch('https://api.rorasocial.com/rora/main/me', { credentials: 'include' });
const me = await response.json();
return { at: new Date().toISOString(), method: 'Web Inspector read-only; not touch proof', path: location.pathname, origin: location.origin,
  entry: Array.from(document.scripts).map(s => s.src).filter(Boolean), visibility: document.visibilityState,
  account: me.id ?? me.user?.id ?? me.userId, meStatus: response.status, journalHash: await digest(raw), rows, durable, push,
  counts: { drafts: rows.filter(r => r.type === 'draft').length, actions: rows.filter(r => r.type === 'action').length, mutations: rows.filter(r => r.type === 'mutation').length },
  focus: document.activeElement?.tagName, dialogs: document.querySelectorAll('[role=dialog]').length,
  viewport: { width: innerWidth, height: innerHeight, scale: visualViewport?.scale, vvHeight: visualViewport?.height, offsetTop: visualViewport?.offsetTop },
};

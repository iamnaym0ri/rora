// Bounded read-only inspection. No navigation, draft writes, sends or collectors.
const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value || '')))).map(x => x.toString(16).padStart(2, '0')).join('');
const summarize = raw => {
  if (typeof raw !== 'string') throw Error('Missing recovery journal; cannot infer zero actions');
  const journal = JSON.parse(raw);
  if (!Array.isArray(journal.rows)) throw Error('Recovery rows are not an array');
  return {
    rows: journal.rows.map(row => {
      const value = row.value;
      const obj = value && typeof value === 'object' ? value : {};
      const text = typeof value === 'string' ? value : obj.text || '';
      return {account: row.account, key: row.key, type: row.type, state: obj.state || null, valueType: value === null ? 'null' : typeof value, textChars: typeof text === 'string' ? text.length : null, files: Array.isArray(obj.files) ? obj.files.length : 0};
    }),
    actions: journal.rows.filter(row => row.type === 'action').length,
  };
};
const working = localStorage.getItem('rora.recovery.v1');
const databases = await indexedDB.databases();
if (!databases.some(db => db.name === 'rora.recovery.durable.v1')) throw Error('Missing durable database');
const db = await new Promise((resolve, reject) => {
  const request = indexedDB.open('rora.recovery.durable.v1');
  request.onupgradeneeded = () => { request.transaction.abort(); reject(Error('Unexpected database creation')); };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
let record;
try {
  record = await new Promise((resolve, reject) => {
    const tx = db.transaction('journal', 'readonly');
    let value;
    tx.objectStore('journal').get('current').onsuccess = event => { value = event.target.result; };
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(tx.error);
  });
} finally { db.close(); }
if (typeof record?.raw !== 'string') throw Error('Missing durable current record');

const hashes = {};
for (const key of ['rora.recovery.v1', 'rora.push.binding.v1', 'rora.push.taps.v1', 'rora.push.installation.v1', 'rora.push.notificationOwner.v1']) hashes[key] = await hash(localStorage.getItem(key));
return {
  at: new Date().toISOString(), origin: location.origin, path: location.pathname,
  entries: [...document.scripts].map(node => node.src).filter(Boolean),
  visibility: document.visibilityState, online: navigator.onLine, deviceEpoch: Date.now(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  working: {hash: await hash(working), journal: summarize(working)},
  durable: {present: true, recordPresent: true, matchesWorking: record.raw === working, hash: await hash(record.raw), journal: summarize(record.raw)},
  hashes,
  activeTag: document.activeElement?.tagName,
  activeIsEditable: !!document.activeElement?.matches('input,textarea,[contenteditable=true]'),
  visibleDialogs: [...document.querySelectorAll('[role="dialog"]')].filter(node => node.getClientRects().length > 0).map(node => node.getAttribute('aria-label') || node.getAttribute('aria-labelledby')),
  viewport: {width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth},
  diagnosticKeys: Object.keys(window).filter(key => /^__(?:wi_|c7|rora.*(?:probe|audit|collect|test))/i.test(key)),
  accountGate: (() => { const el=document.querySelector('[data-account-status]'); return el ? {status:el.dataset.accountStatus,code:el.dataset.accountCode,title:el.querySelector('h2')?.textContent}:null; })(),
  offlineLabel: document.body.innerText.includes('No internet connection'),
  connectionLabel: document.body.innerText.includes('Can’t connect to Rora'),
  serverUnavailableLabel: document.body.innerText.includes('Rora is temporarily unavailable'),
  resources: performance.getEntriesByType('resource').filter(r => {try{return new URL(r.name).hostname==='api.rorasocial.com'}catch{return false}}).slice(-25).map(r => ({path:new URL(r.name).pathname,initiator:r.initiatorType,durationMs:Math.round(r.duration),responseStatus:r.responseStatus||null})),
  feed: {mainPresent:!!document.querySelector('main'),articleCount:document.querySelectorAll('article').length,feedCardCount:document.querySelectorAll('.main-feed-packet-shell').length},
  legalStatusUnavailable: [...document.querySelectorAll('h2')].some(e=>e.textContent==='Unable to check account status'),
  legalGatePresent: !!document.querySelector('.legal-gate-overlay'),
  openingGate: document.body.innerText.includes('Opening Rora'),
  storageError: /Recovery storage is unavailable/.test(document.body.innerText),
};

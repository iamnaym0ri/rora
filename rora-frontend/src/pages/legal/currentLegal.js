import { useEffect, useSyncExternalStore } from 'react';
import axios from 'axios';
import catalog from '../../../../shared/legal/catalog.json';

// REFINEMENT 2.2.19z (#2700, server #2698): the Terms and Privacy Policy in force are the server's, not this bundle's.
// At 00:00 UTC on the upcoming pair's effective date the server's scheduled job moves its selection
// (legal_current_documents), and GET /rora/main/legal/catalog answers it as `current` (`upcoming` is null once it is
// selected). The legal gate, sign-up, the birthday routes' X-Rora-Privacy-Document, /terms, /privacy, /legal/upcoming
// and the history labels all read this one selection, so what is shown is what shownLegal names, and a bundle built
// before a switch never submits a superseded pair (409 legal_version_stale, in a loop). This bundle's own pair is
// only the fallback while the catalog can't be read. A document the bundle doesn't carry (a later revision) is taken
// from the served catalog only when its text hashes to its id: the content address the server validates.
const KINDS = ['terms', 'privacy'];
export const LEGAL_CATALOG_PATH = '/rora/main/legal/catalog';

const idsOf = pair => (pair && typeof pair === 'object' && KINDS.every(kind => typeof pair[kind] === 'string' && pair[kind])
  ? { terms: pair.terms, privacy: pair.privacy } : null);
const docIds = docs => (docs ? { terms: docs.terms.id, privacy: docs.privacy.id } : null);
const sameIds = (a, b) => Boolean(a && b) && KINDS.every(kind => a[kind] === b[kind]);
function bundledDocs(ids) {
  const docs = ids && Object.fromEntries(KINDS.map(kind => [kind, catalog.documents[ids[kind]]]));
  return docs && KINDS.every(kind => docs[kind]?.kind === kind && docs[kind].id === ids[kind]) ? Object.freeze(docs) : null;
}
const hex = buffer => Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
async function servedDocument(kind, id, served) {
  const doc = served?.[id];
  if (!doc || typeof doc !== 'object' || doc.id !== id || doc.kind !== kind || typeof doc.version !== 'string'
    || typeof doc.contentText !== 'string' || !/^[0-9a-f]{64}$/.test(doc.sha256 || '')
    || id !== `${kind}:${doc.version}:${doc.sha256.slice(0, 16)}`) return null;
  try {
    if (hex(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(doc.contentText))) !== doc.sha256) return null;
    const content = JSON.parse(doc.contentText);
    const readable = typeof content?.title === 'string' && Array.isArray(content.sections) && content.sections.length > 0
      && content.sections.every(section => typeof section?.id === 'string' && typeof section.title === 'string'
        && Array.isArray(section.paragraphs) && section.paragraphs.every(paragraph => typeof paragraph === 'string'));
    if (!readable) return null;
    const dated = typeof doc.effectiveDate === 'string' || doc.effectiveDate === null ? { effectiveDate: doc.effectiveDate } : {};
    return Object.freeze({ id, kind, version: doc.version, sha256: doc.sha256, ...dated, content });
  } catch { return null; }
}
async function resolveDocs(ids, served) {
  if (!ids) return null;
  const docs = {};
  for (const kind of KINDS) {
    const bundled = catalog.documents[ids[kind]];
    docs[kind] = bundled?.kind === kind && bundled.id === ids[kind] ? bundled : await servedDocument(kind, ids[kind], served);
    if (!docs[kind]) return null;
  }
  return Object.freeze(docs);
}

export const bundledLegal = bundledDocs(catalog.current);
const bundledUpcoming = catalog.upcoming && !sameIds(idsOf(catalog.upcoming), idsOf(catalog.current)) ? bundledDocs(catalog.upcoming) : null;
// From the bundled upcoming pair's effective date (00:00 UTC, the server's own boundary) this bundle's pair may have
// been replaced, so the readers wait for the server's answer instead of showing it first.
const switchDate = bundledUpcoming && KINDS.map(kind => bundledUpcoming[kind].effectiveDate).find(date => /^\d{4}-\d{2}-\d{2}$/.test(date || ''));
export function bundledPairMayBeSuperseded(now = Date.now()) {
  return Boolean(switchDate) && now >= Date.parse(`${switchDate}T00:00:00Z`);
}

// current / upcoming: { terms, privacy } documents; notice: the server's upcoming record (dates) for that pair;
// documents: served documents this bundle lacks, by id; served: the server answered; settled: a read finished.
let selection = Object.freeze({ current: bundledLegal, upcoming: bundledUpcoming, notice: null, documents: Object.freeze({}), served: false, settled: false });
const listeners = new Set();
function publish(next) {
  selection = Object.freeze(next);
  for (const listener of [...listeners]) listener();
  return selection;
}
export async function selectionFromCatalog(data) {
  const currentIds = idsOf(data?.current);
  const current = await resolveDocs(currentIds, data?.documents);
  if (!current) return null;
  const noticeIds = idsOf(data?.upcoming);
  const upcomingIds = noticeIds || docIds(bundledUpcoming);
  const upcoming = upcomingIds && !sameIds(upcomingIds, currentIds) ? await resolveDocs(upcomingIds, data?.documents) : null;
  const notice = upcoming && sameIds(noticeIds, docIds(upcoming)) ? data.upcoming : null;
  const documents = Object.fromEntries([current, upcoming].filter(Boolean).flatMap(docs => KINDS.map(kind => docs[kind]))
    .filter(doc => catalog.documents[doc.id] !== doc).map(doc => [doc.id, doc]));
  return { current, upcoming, notice, documents: Object.freeze(documents), served: true, settled: true };
}

let flight = null;
// One read serves every caller in flight. Never rejects: without an answer the selection stays as it is (the bundled
// pair until the server has answered once).
export function loadLegalSelection({ refresh = false } = {}) {
  if (flight) return flight;
  if (selection.served && !refresh) return Promise.resolve(selection);
  flight = axios.get(LEGAL_CATALOG_PATH, { roraConnectionCheck: true })
    .then(({ data }) => selectionFromCatalog(data))
    .catch(() => null)
    .then(next => (next ? publish(next) : selection.settled ? selection : publish({ ...selection, settled: true })))
    .finally(() => { flight = null; });
  return flight;
}

// The consent status names the versions the server requires. When they aren't the ones selected here (the pair
// switched while Rora was open), read the catalog again, once per required pair.
let reconciled = '';
export function reconcileLegalSelection(required) {
  if (!selection.served) return loadLegalSelection();
  const key = required?.terms && required?.privacy ? `${required.terms}\n${required.privacy}` : '';
  if (!key || reconciled === key || KINDS.every(kind => selection.current[kind].version === required[kind])) return Promise.resolve(selection);
  reconciled = key;
  return loadLegalSelection({ refresh: true });
}

const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
const snapshot = () => selection;
// `read: false` follows the selection without asking the server (a frame that only needs the Upcoming tab).
export function useLegalSelection({ read = true } = {}) {
  const value = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => { if (read && !selection.served) void loadLegalSelection(); }, [read]);
  return value;
}
// Nothing answered yet, and this bundle's pair may be the superseded one: the readers hold.
export function legalSelectionPending(value = selection, now = Date.now()) {
  return !value.settled && bundledPairMayBeSuperseded(now);
}

export function shownLegalSubmission(idempotencyKey, legal = selection.current) {
  return { idempotencyKey, ...Object.fromEntries(KINDS.map(kind => [kind, { id: legal[kind].id, sha256: legal[kind].sha256 }])) };
}
export async function readShownLegal(idempotencyKey) {
  return shownLegalSubmission(idempotencyKey, (await loadLegalSelection()).current);
}
export async function currentPrivacyDocumentId() {
  return (await loadLegalSelection()).current.privacy.id;
}

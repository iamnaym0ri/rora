import fs from 'node:fs';
import crypto from 'node:crypto';
import { inspectScheduledActivation } from '../../../shared/legal/releaseGuard.mjs';
export const legalCatalog = JSON.parse(fs.readFileSync(new URL('../../../shared/legal/catalog.json', import.meta.url), 'utf8'));
export function assertLegalCatalog(catalog) {
  for (const [id, doc] of Object.entries(catalog.documents)) {
    if (crypto.createHash('sha256').update(doc.contentText).digest('hex') !== doc.sha256
      || JSON.stringify(JSON.parse(doc.contentText)) !== JSON.stringify(doc.content)
      || id !== doc.id || id !== `${doc.kind}:${doc.version}:${doc.sha256.slice(0,16)}`) {
      throw new Error('Legal document content or digest mismatch');
    }
  }
  for (const kind of ['terms', 'privacy']) {
    if (catalog.documents[catalog.current[kind]]?.kind !== kind) throw new Error('Legal current document mismatch');
  }
  return catalog;
}
assertLegalCatalog(legalCatalog);
// REFINEMENT #2692: the pair in force is the database selection (legal_current_documents), and the scheduled job
// (legalActivationService.js) moves it to the reviewed upcoming pair at 00:00 UTC on its effective date. This build may
// present two pairs: the bundled current one, always; and the upcoming one only from that moment, and only when the
// release records every prerequisite (inspectScheduledActivation). Request paths follow the database within that set.
export const legalRelease = JSON.parse(fs.readFileSync(new URL('../../../shared/legal/release.json', import.meta.url), 'utf8'));
export function createLegalSelection(catalog = legalCatalog, release = legalRelease) {
  // The build's documents and release record never change while it runs; only the date does.
  const readiness = inspectScheduledActivation(catalog, release);
  const bundled = { terms: catalog.current.terms, privacy: catalog.current.privacy };
  const scheduledLegalPair = ({ now = new Date() } = {}) => (!readiness.issues.length
    && now.toISOString().slice(0, 10) >= readiness.effectiveDate ? { ...readiness.selection } : null);
  const presentableLegalPairs = ({ now } = {}) => [bundled, scheduledLegalPair({ now })].filter(Boolean);
  // The selection read from the database, as a pair this build can present; null when it cannot (a stale build).
  const servedLegalPair = (selected, { now } = {}) => presentableLegalPairs({ now })
    .find((pair) => selected?.terms_id === pair.terms && selected?.privacy_id === pair.privacy) || null;
  return { scheduledLegalPair, presentableLegalPairs, servedLegalPair };
}
export const { scheduledLegalPair, presentableLegalPairs, servedLegalPair } = createLegalSelection();
// The submitted pair must be one this build may present now; accept_legal_documents_v2 then holds it to the database
// selection, so a pair shown a moment before or after the switch is refused there (legal_version_stale), never recorded.
export function validateShownLegal(body, { now } = {}) {
  const shown = body?.shownLegal;
  if (!shown || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(shown.idempotencyKey || '')) {
    throw Object.assign(new Error('Reload the legal documents before continuing.'), { code: 'legal_presentation_required', status: 400 });
  }
  const matches = presentableLegalPairs({ now }).some((pair) => ['terms', 'privacy'].every((kind) => {
    const doc = legalCatalog.documents[pair[kind]];
    return shown[kind]?.id === doc.id && shown[kind]?.sha256 === doc.sha256;
  }));
  if (!matches) {
    throw Object.assign(new Error('The legal documents have changed. Reload and review the current versions.'), { code: 'legal_version_stale', status: 409 });
  }
  return shown;
}

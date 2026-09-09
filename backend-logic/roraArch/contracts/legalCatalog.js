import fs from 'node:fs';
import crypto from 'node:crypto';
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
export function validateShownLegal(body) {
  const shown = body?.shownLegal;
  if (!shown || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(shown.idempotencyKey || '')) {
    throw Object.assign(new Error('Reload the legal documents before continuing.'), { code: 'legal_presentation_required', status: 400 });
  }
  for (const kind of ['terms', 'privacy']) {
    const doc = legalCatalog.documents[legalCatalog.current[kind]];
    if (shown[kind]?.id !== doc.id || shown[kind]?.sha256 !== doc.sha256) {
      throw Object.assign(new Error('The legal documents have changed. Reload and review the current versions.'), { code: 'legal_version_stale', status: 409 });
    }
  }
  return shown;
}

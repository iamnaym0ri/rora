import catalog from '../../../../shared/legal/catalog.json';
export const currentLegal = Object.fromEntries(Object.entries(catalog.current).map(([key, id]) => [key, catalog.documents[id]]));
export function shownLegalSubmission(idempotencyKey) {
  return { idempotencyKey, ...Object.fromEntries(Object.entries(currentLegal).map(([key, doc]) => [key, { id: doc.id, sha256: doc.sha256 }])) };
}

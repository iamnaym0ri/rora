// Shared Node-side build/runtime check. No environment switch bypasses a
// mismatched notice or substitutes for the recorded release prerequisites.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const REQUIRED_CHECKS = ['operator_identity', 'contact_and_market_scope', 'liability_choice', 'origin_and_cdn',
  'retained_copies', 'schema_and_workers', 'deployed_scheduling', 'provider_configuration', 'mailbox_delivery',
  'absence_and_removal', 'age_and_regions', 'advance_notice', 'admin_data_handling', 'reviewedFinalDocuments'];

export function inspectLegalRelease(catalog, release, { now = new Date(), forCollection = false } = {}) {
  const issues = [];
  if (!release?.activationAllowed) issues.push('release_prerequisites_unresolved');
  for (const kind of ['terms', 'privacy']) {
    const expected = release?.intendedSelection?.[kind];
    const doc = catalog?.documents?.[catalog?.current?.[kind]];
    if (!expected || doc?.id !== expected) { issues.push(`${kind}_selection_mismatch`); continue; }
    try {
      if (createHash('sha256').update(doc.contentText || '').digest('hex') !== doc.sha256 || doc.sha256 !== release.documentHashes?.[kind]
        || JSON.stringify(JSON.parse(doc.contentText || '{}')) !== JSON.stringify(doc.content)) issues.push(`${kind}_content_mismatch`);
    } catch { issues.push(`${kind}_content_mismatch`); }
    if (!doc.effectiveDate || doc.effectiveDate !== release.effectiveDate) issues.push(`${kind}_effective_date_missing_or_mismatched`);
    if (forCollection && doc.effectiveDate > now.toISOString().slice(0, 10)) issues.push(`${kind}_not_effective`);
  }
  if (!release?.requirements || REQUIRED_CHECKS.some(key => release.requirements[key] !== true)
    || Object.values(release.requirements).some(value => value !== true)) issues.push('release_evidence_incomplete');
  return [...new Set(issues)];
}
export function readLegalRelease() {
  return {
    catalog: JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8')),
    release: JSON.parse(readFileSync(new URL('./release.json', import.meta.url), 'utf8')),
  };
}
// Ordinary artifacts can be built before publication. They must faithfully
// contain the currently selected documents and bound source, without claiming
// that collection, deployment or a future notice is ready.
export function assertLegalArtifactIntegrity({verifySources=true}={}) {
  const {catalog,release}=readLegalRelease();
  const issues=[];
  for(const kind of ['terms','privacy']){
    const doc=catalog.documents?.[catalog.current?.[kind]];
    try {
      if(!doc || createHash('sha256').update(doc.contentText).digest('hex')!==doc.sha256
        || JSON.stringify(JSON.parse(doc.contentText))!==JSON.stringify(doc.content)) issues.push(`${kind}_content_mismatch`);
    }catch{issues.push(`${kind}_content_mismatch`);}
  }
  if(verifySources){
    if(!Object.keys(release.sourceBindings||{}).length)issues.push('source_bindings_missing');
    for(const [file,hash] of Object.entries(release.sourceBindings||{})){
      try{if(createHash('sha256').update(readFileSync(new URL(`../../${file}`,import.meta.url))).digest('hex')!==hash)issues.push(`source_mismatch:${file}`);}
      catch{issues.push(`source_missing:${file}`);}
    }
  }
  if(issues.length)throw Object.assign(new Error('Legal artifact integrity failed.'),{code:'legal_artifact_mismatch',issues});
  return release;
}
export function assertLegalReleaseReady({ forCollection = true, verifySources = false } = {}) {
  const { catalog, release } = readLegalRelease();
  const issues = inspectLegalRelease(catalog, release, { forCollection });
  for (const [file, hash] of Object.entries(verifySources ? release.sourceBindings || {} : {})) {
    try {
      if (createHash('sha256').update(readFileSync(new URL(`../../${file}`, import.meta.url))).digest('hex') !== hash) issues.push(`source_mismatch:${file}`);
    } catch { issues.push(`source_missing:${file}`); }
  }
  if (issues.length) throw Object.assign(new Error('The coordinated legal release is not ready.'), { code: 'legal_release_not_ready', issues });
  return release;
}

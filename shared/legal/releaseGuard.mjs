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
  if(issues.length)throw Object.assign(new Error(`Legal artifact integrity failed:\n- ${issues.join('\n- ')}`),{code:'legal_artifact_mismatch',issues});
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

// ─── Serving a document is not activating one ────────────────────────────────
// `inspectLegalRelease` above answers: may Rora ACTIVATE the intended Terms and
// Privacy pair? That needs every recorded prerequisite, an effective date, and
// a catalog already pointing at the pair. It is the right gate for
// `activateLegalCatalog.mjs` and for processing only the new documents describe.
//
// It is the wrong question to ask of an ordinary request, and asking it there
// closed the whole application. The intended pair is deliberately not effective
// while existing account holders are inside their notice period, so every
// account route answered 503 for a reason that had nothing to do with the
// request in front of it — a future policy date is not an outage.
//
// What an ordinary request depends on is narrower and answerable today: are the
// documents this deployment actually SHOWS attestable — the exact bytes whose
// digest is published, parsing to the structure served, under the id derived
// from them — and is a shown document not one whose own effective date is still
// in the future? Nothing about a later revision changes those answers.
export function inspectLegalServing(catalog, { now = new Date() } = {}) {
  const issues = [];
  const today = now.toISOString().slice(0, 10);
  for (const kind of ['terms', 'privacy']) {
    const id = catalog?.current?.[kind];
    const doc = id ? catalog?.documents?.[id] : null;
    if (!doc || doc.kind !== kind || doc.id !== id) { issues.push(`${kind}_selection_missing`); continue; }
    try {
      const digest = createHash('sha256').update(doc.contentText || '').digest('hex');
      // The id carries the digest, so a swapped body cannot keep its name.
      if (digest !== doc.sha256 || id !== `${doc.kind}:${doc.version}:${digest.slice(0, 16)}`
        || JSON.stringify(JSON.parse(doc.contentText || '{}')) !== JSON.stringify(doc.content)) {
        issues.push(`${kind}_content_mismatch`);
      }
    } catch { issues.push(`${kind}_content_mismatch`); }
    // A document may be published before it applies, but it must never be the
    // one presented as current while its own start date is still ahead.
    if (doc.effectiveDate && doc.effectiveDate > today) issues.push(`${kind}_not_effective`);
  }
  return [...new Set(issues)];
}

// ─── The scheduled switch (REFINEMENT #2692, owner 23 Nov 2026) ─────────────
// The upcoming pair takes effect by itself at 00:00 UTC on its effective date:
// the same UTC day boundary record_legal_notice_v1 derives the date with. Until
// then, and whenever any recorded prerequisite is missing, nothing switches.
// This answers only "may the reviewed upcoming pair become the one in force
// now?". The database selection (legal_current_documents) stays the authority
// on what IS in force; the scheduled job is the only code path that moves it.
// `notice` (the legal_upcoming_notice row) is checked when given: the job passes
// it; request paths, which only ever follow the database, do not need it.
export function inspectScheduledActivation(catalog, release, { notice, now = new Date() } = {}) {
  const issues = [];
  if (!release?.activationAllowed) issues.push('release_prerequisites_unresolved');
  if (!release?.requirements || REQUIRED_CHECKS.some(key => release.requirements[key] !== true)
    || Object.values(release.requirements).some(value => value !== true)) issues.push('release_evidence_incomplete');
  const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(release?.effectiveDate || '') ? release.effectiveDate : null;
  if (!effectiveDate) issues.push('effective_date_missing');
  const selection = { terms: catalog?.upcoming?.terms || null, privacy: catalog?.upcoming?.privacy || null };
  for (const kind of ['terms', 'privacy']) {
    const id = selection[kind];
    if (!id || id !== release?.intendedSelection?.[kind]) { issues.push(`upcoming_${kind}_not_the_reviewed_pair`); continue; }
    const doc = catalog?.documents?.[id];
    try {
      const digest = createHash('sha256').update(doc.contentText || '').digest('hex');
      if (doc.kind !== kind || doc.id !== id || digest !== doc.sha256 || id !== `${doc.kind}:${doc.version}:${digest.slice(0, 16)}`
        || digest !== release.documentHashes?.[kind] || JSON.stringify(JSON.parse(doc.contentText)) !== JSON.stringify(doc.content)) issues.push(`upcoming_${kind}_content_mismatch`);
    } catch { issues.push(`upcoming_${kind}_content_mismatch`); }
    if (!doc?.effectiveDate || doc.effectiveDate !== effectiveDate) issues.push(`upcoming_${kind}_effective_date_mismatch`);
    if (notice !== undefined && notice?.[`${kind}_id`] !== id) issues.push(`notice_${kind}_mismatch`);
  }
  if (notice !== undefined && String(notice?.effective_date ?? '').slice(0, 10) !== effectiveDate) issues.push('notice_effective_date_mismatch');
  const due = Boolean(effectiveDate) && now.toISOString().slice(0, 10) >= effectiveDate;
  return { due, effectiveDate, selection, issues: [...new Set(issues)] };
}

// Returns the ids actually being served, so a caller that must pin what the
// user was shown reads it from here rather than from the intended selection.
export function assertLegalServingReady({ now = new Date() } = {}) {
  const { catalog, release } = readLegalRelease();
  const issues = inspectLegalServing(catalog, { now });
  if (issues.length) throw Object.assign(new Error('The served legal documents cannot be attested.'), { code: 'legal_documents_unattestable', issues });
  return { catalog, release, shown: { terms: catalog.current.terms, privacy: catalog.current.privacy } };
}

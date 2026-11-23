// REFINEMENT #2692 (owner, 23 Nov 2026): the upcoming Terms and Privacy Policy take effect by themselves at 00:00 UTC on
// their effective date, with no person or agent having to remember the date. This runs every minute as the essential job
// `essential.legal_activation` (accountLifecycleScheduler.js: one holder at a time through the durable lease).
//
// It moves exactly one thing: the database selection (legal_current_documents) from the bundled current pair to the
// reviewed upcoming pair, as one compare-and-swap through the backend's own service_role grant. It never writes a
// document, a notice, an acceptance or a date. Request paths follow the selection (contracts/legalCatalog.js), and
// every account is then asked to agree to the documents in force, as /legal/upcoming has said since 31 October.
//
// Before the date, and after the switch, it does nothing. On the date it refuses unless the release records every
// prerequisite and the notice record names the same pair and date (inspectScheduledActivation): a due but blocked
// switch fails the job, so the operator is alerted (the scheduler's maintenance alert) rather than the date passing
// silently.
import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";
import { legalCatalog, legalRelease } from "../contracts/legalCatalog.js";
import { inspectScheduledActivation } from "../../../shared/legal/releaseGuard.mjs";

const fail = (code, cause) => Object.assign(new Error("Scheduled legal activation did not complete"), { code, ...(cause ? { cause } : {}) });
const samePair = (row, pair) => row?.terms_id === pair.terms && row?.privacy_id === pair.privacy;

export async function runScheduledLegalActivation({ now = new Date(), db = supabase, catalog = legalCatalog, release = legalRelease, log = logger } = {}) {
  const [noticeRead, selectedRead] = await Promise.all([
    db.from("legal_upcoming_notice").select("terms_id,privacy_id,effective_date").eq("singleton", true).maybeSingle(),
    db.from("legal_current_documents").select("terms_id,privacy_id").eq("singleton", true).maybeSingle(),
  ]);
  if (noticeRead.error || selectedRead.error || !selectedRead.data) throw fail("legal_activation_state_unavailable", noticeRead.error || selectedRead.error);
  const notice = noticeRead.data, selected = selectedRead.data;
  // Nothing scheduled, or already in force: the normal state on every day but one.
  if (!notice || (selected.terms_id === notice.terms_id && selected.privacy_id === notice.privacy_id)) return { activated: 0 };
  const inspection = inspectScheduledActivation(catalog, release, { notice, now });
  if (!inspection.due) return { activated: 0 };
  if (inspection.issues.length) {
    log.error({ context: "legal.activation", effectiveDate: inspection.effectiveDate, issues: inspection.issues },
      "The upcoming legal documents are due but cannot take effect");
    throw fail("legal_activation_blocked");
  }
  const from = { terms: catalog.current.terms, privacy: catalog.current.privacy };
  if (!samePair(selected, from)) throw fail("legal_activation_selection_unexpected");
  const { data: rows, error } = await db.from("legal_current_documents")
    .update({ terms_id: inspection.selection.terms, privacy_id: inspection.selection.privacy })
    .eq("singleton", true).eq("terms_id", from.terms).eq("privacy_id", from.privacy)
    .select("terms_id,privacy_id");
  if (error) throw fail("legal_activation_write_failed", error);
  if (rows?.length !== 1 || !samePair(rows[0], inspection.selection)) {
    // Another holder may have switched it a moment earlier; anything else is not ours to overwrite.
    const { data: after } = await db.from("legal_current_documents").select("terms_id,privacy_id").eq("singleton", true).maybeSingle();
    if (samePair(after, inspection.selection)) return { activated: 0 };
    throw fail("legal_activation_selection_unexpected");
  }
  log.info({ context: "legal.activation", terms: inspection.selection.terms, privacy: inspection.selection.privacy,
    effectiveDate: inspection.effectiveDate, at: now.toISOString() }, "Scheduled legal activation: the upcoming Terms and Privacy Policy are now in force");
  return { activated: 1 };
}

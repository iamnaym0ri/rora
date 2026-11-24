import { getAccountLifecycle } from "../models/lifecycleVisibility.js";
import { supabase } from "../../shared/db.js";
import { legalCatalog, validateShownLegal, servedLegalPair, scheduledLegalPair } from "../contracts/legalCatalog.js";
import * as settingsModel from "../models/settingsModel.js";
import { buildDefaults } from "../contracts/mainSettingsSchema.js";
import {
  buildLegalStatusFromSettings,
  permitsLegacyLegalSettings,
} from "../contracts/legalPolicy.js";
import { validateSessionUser } from "../contracts/sessionGuard.js";
import { logger } from "../../shared/logger.js";
import { publicInterimNotices } from "../../mediaArch/knownContent/photoDnaNotice.js";

function clone(value) {
  if (!value || typeof value !== "object") return {};
  return JSON.parse(JSON.stringify(value));
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
  const out = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      out[key] &&
      typeof out[key] === "object" &&
      !Array.isArray(out[key])
    ) {
      out[key] = deepMerge(out[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function buildUserDefaultsContext(user = null, userId = null) {
  if (user && typeof user === "object") {
    return {
      id: Number(user.id || userId || 0) || null,
      username: user.username || null,
      email: null, // settings documents keep no copy of the address
      name: user.name || null,
    };
  }
  return {
    id: Number(userId || 0) || null,
    username: null,
    email: null,
    name: null,
  };
}

async function loadResolvedSettings(userId, user = null) {
  const defaults = buildDefaults(buildUserDefaultsContext(user, userId));
  const row = await settingsModel.getSettingsRow(userId);
  const stored = clone(row?.settings || {});
  const merged = deepMerge(defaults, stored);
  return {
    defaults,
    row,
    merged,
  };
}

export async function persistLegalAcceptanceForUser(userId, user = null, body = {}, action = "existing_user") {
  const shown = validateShownLegal(body);
  const { data, error } = await supabase.rpc("accept_legal_documents_v2", {
    p_user_id: Number(userId), p_key: shown.idempotencyKey,
    p_terms_id: shown.terms.id, p_terms_hash: shown.terms.sha256,
    p_privacy_id: shown.privacy.id, p_privacy_hash: shown.privacy.sha256,
    p_action: action, p_agree_terms: body.acceptedTerms === true, p_ack_privacy: body.acceptedPrivacy === true,
  });
  if (error) throw error;
  if (!data?.[0]?.id) throw Object.assign(new Error("Acceptance was not persisted"), { code: "legal_write_failed" });
  return data[0];
}

export async function getLegalStatusForUser(userId, user = null) {
  // REFINEMENT List 03 part 5: the three reads are independent, so they start together (each is a ~20 ms round trip to
  // the database across the Tailnet; in sequence they were 69 ms of every authenticated request). Their results are
  // used, and their errors thrown, in exactly the order they were before: the same reads, the same answers.
  const [settled, catalogRead, eventsRead] = await Promise.allSettled([
    loadResolvedSettings(userId, user),
    supabase.from("legal_current_documents").select("*").eq("singleton", true).single(),
    supabase.from("legal_acceptance_events").select("id,terms_id,privacy_id,accepted_at,action")
      .eq("user_id", userId).order("accepted_at", { ascending: false }).limit(100),
  ]);
  if (settled.status === "rejected") throw settled.reason;
  const { merged } = settled.value;
  const legacy = buildLegalStatusFromSettings(merged);
  if (catalogRead.status === "rejected") throw catalogRead.reason;
  const { data: current, error: catalogError } = catalogRead.value;
  if (catalogError) throw catalogError;
  // Never unlock against a deployed catalog which this reader cannot display. Since #2692 that is the bundled pair or,
  // from 00:00 UTC on its effective date, the reviewed upcoming pair the scheduled job selects (contracts/legalCatalog.js).
  if (!servedLegalPair(current)) {
    throw Object.assign(new Error("Reload Rora to review the current legal documents."), { code: "legal_version_stale" });
  }
  const requiredVersions = { terms: legalCatalog.documents[current.terms_id].version, privacy: legalCatalog.documents[current.privacy_id].version };
  if (eventsRead.status === "rejected") throw eventsRead.reason;
  const { data: events, error } = eventsRead.value;
  if (error) throw error;
  const accepted = (events || []).find((event) => event.terms_id === current.terms_id && event.privacy_id === current.privacy_id);
  if (accepted) return { ...legacy, requiredVersions,
    acceptedAll: true, evidence: "presented_document_event", history: events,
    acceptedTerms: { version: legalCatalog.documents[current.terms_id].version, acceptedAt: accepted.accepted_at, isCurrent: true },
    acceptedPrivacy: { version: legalCatalog.documents[current.privacy_id].version, acceptedAt: accepted.accepted_at, isCurrent: true },
  };
  const { data: account, error: accountError } = await supabase.from("rora").select("created_at").eq("id", userId).single();
  if (accountError) throw accountError;
  const preexisting = permitsLegacyLegalSettings(current) && account?.created_at && new Date(account.created_at) < new Date(current.legacy_cutoff);
  // Historical settings retain their limited provenance. They are not converted
  // into fabricated shown-document events or accepted for new registrations.
  return { ...legacy, requiredVersions, acceptedAll: Boolean(preexisting && legacy.acceptedAll),
    acceptedTerms: { ...legacy.acceptedTerms, isCurrent: Boolean(preexisting && legacy.acceptedTerms.isCurrent) },
    acceptedPrivacy: { ...legacy.acceptedPrivacy, isCurrent: Boolean(preexisting && legacy.acceptedPrivacy.isCurrent) },
    evidence: preexisting ? "legacy_version_stamp_unverified_presentation" : "none", history: events || [] };
}

// The catalog itself is a build artifact, but the advance-notice dates are not:
// publication and delivery are events that happen after this code ships, so
// they are read from the record written during the controlled window. A
// database that cannot answer must not take the readers down with it — the
// documents are still served, without dates that are not yet knowable.
export async function getPublicLegalCatalog(req, res) {
  // #2692: `current` is the pair in force, read from the database selection the scheduled job moves at 00:00 UTC on
  // the effective date. A database that cannot answer falls back to this build's own clock rule, never to a pair it
  // cannot present.
  const [noticeRead, selectedRead] = await Promise.allSettled([
    supabase.from("legal_upcoming_notice")
      .select("terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date")
      .eq("singleton", true).maybeSingle(),
    supabase.from("legal_current_documents").select("terms_id,privacy_id").eq("singleton", true).maybeSingle(),
  ]);
  let notice = null;
  try {
    if (noticeRead.status === "rejected") throw noticeRead.reason;
    if (noticeRead.value.error) throw noticeRead.value.error;
    notice = noticeRead.value.data || null;
  } catch (error) {
    logger.warn({ err: error, context: "legal.upcomingNotice" }, "Upcoming legal notice unavailable; serving documents without it");
  }
  let current = null;
  try {
    if (selectedRead.status === "rejected") throw selectedRead.reason;
    if (selectedRead.value.error) throw selectedRead.value.error;
    current = servedLegalPair(selectedRead.value.data);
  } catch (error) {
    logger.warn({ err: error, context: "legal.currentSelection" }, "Current legal selection unavailable; serving the build's own");
  }
  current = current || scheduledLegalPair() || { terms: legalCatalog.current.terms, privacy: legalCatalog.current.privacy };
  // A pointer to a document this build does not carry would be a link to
  // nowhere, and once the pair is selected there is nothing upcoming to show.
  const upcoming = notice
    && legalCatalog.documents[notice.terms_id] && legalCatalog.documents[notice.privacy_id]
    && (notice.terms_id !== current.terms || notice.privacy_id !== current.privacy)
    ? {
      terms: notice.terms_id, privacy: notice.privacy_id, path: notice.notice_path,
      noticeIntervalDays: notice.notice_interval_days,
      publishedAt: notice.published_at, notifiedAt: notice.notified_at, effectiveDate: notice.effective_date,
    }
    : null;
  // PhotoDNA switch-on (11 Nov 2026): a notice that holds only while a runtime configuration is set is added here,
  // never to the bundled catalog (photoDnaNotice.js). The documents, their hashes and `current` are unchanged.
  res.set("Cache-Control", "no-store").json({ ...legalCatalog, current, interimNotices: publicInterimNotices(legalCatalog.interimNotices), upcoming });
}

export async function getConsentStatus(req, res) {
  const auth = await validateSessionUser(req, res, { useCache: false, allowOnLookupFailure: false });
  if (!auth.ok) {
    if (auth.reason === "lookup_failed") {
      return res.status(503).json({
        message: "Unable to verify your account right now. Please try again.",
        code: "session_validation_failed",
      });
    }

    const code = auth.reason === "missing_account" ? "session_user_missing" : "unauthorized";
    const message = auth.reason === "missing_account"
      ? "Your account no longer exists. Please sign in again."
      : "Unauthorized";
    return res.status(401).json({ message, code });
  }

  const userId = Number(auth.user?.id || 0);

  try {
    return res.status(200).json({ ...await getLegalStatusForUser(userId, req.user || req.session?.user || null), pendingDeletion: await getAccountLifecycle(userId) });
  } catch (error) {
    logger.error({ err: error, context: "getConsentStatus" }, "Failed to fetch legal consent status");
    return res.status(500).json({ message: "Failed to fetch legal consent status." });
  }
}

export async function acceptLegalDocuments(req, res) {
  const auth = await validateSessionUser(req, res, { useCache: false, allowOnLookupFailure: false });
  if (!auth.ok) {
    if (auth.reason === "lookup_failed") {
      return res.status(503).json({
        message: "Unable to verify your account right now. Please try again.",
        code: "session_validation_failed",
      });
    }

    const code = auth.reason === "missing_account" ? "session_user_missing" : "unauthorized";
    const message = auth.reason === "missing_account"
      ? "Your account no longer exists. Please sign in again."
      : "Unauthorized";
    return res.status(401).json({ message, code });
  }

  const userId = Number(auth.user?.id || 0);

  try {
    await persistLegalAcceptanceForUser(userId, req.user || req.session?.user || null, req.body);
    return res.status(200).json({
      message: "Legal documents accepted.",
      ...await getLegalStatusForUser(userId, req.user || req.session?.user || null),
      pendingDeletion: await getAccountLifecycle(userId),
    });
  } catch (error) {
    const code = String(error?.code || error?.message || "");
    if (error?.status || /legal_(?:version_stale|replay_conflict|not_accepted)/.test(code)) {
      return res.status(error?.status || 409).json({ code: /replay/.test(code) ? "legal_replay_conflict" : "legal_version_stale", message: error?.status ? error.message : "Reload and review the legal documents before trying again." });
    }
    logger.error({ err: error, context: "acceptLegalDocuments" }, "Failed to save legal consent");
    return res.status(500).json({ message: "Failed to save legal consent." });
  }
}

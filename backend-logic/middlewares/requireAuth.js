import { getLegalStatusForUser } from "../roraArch/services/legalConsentService.js";
import { AGE_STATUS_COLUMNS, readAgeStatus } from "../roraArch/contracts/ageRepresentation.js";
import { viewerEligibility as deriveViewerEligibility } from "../roraArch/contracts/contentEligibility.js";
import { getAccountLifecycle } from "../roraArch/models/lifecycleVisibility.js";
import { validateBirthDate } from "../roraArch/contracts/birthdayPolicy.js";
// middlewares/requireAuth.js
import { supabase } from "../shared/db.js";
import { clearSessionUser, validateSessionUser } from "../roraArch/contracts/sessionGuard.js";
import { logger } from "../shared/logger.js";
import { timeLimitRefusal, timeLimitStatus } from "../roraArch/services/parentTimeLimit.js";
import { createHash } from "node:crypto";

// The moderation-state read runs on every authed request. Cache a "clean"
// verdict per session for this long so we don't hammer the DB on the burst of
// parallel requests the client fires, and so a single transient read error
// can't 503 the entire app. A ban still propagates within this window.
const ACCOUNT_BLOCK_CACHE_MS = 30 * 1000;

// The "clean" verdict lives in this process, not in the session (release 2.2.19v follow-up, Redis session speed-ups).
// Written into the session, it changed the session every 30 s, and express-session saves a changed session whole: a
// Postgres session write every 30 s per active session, the last of the three bookkeeping stamps (with
// sessionGuard's 15 s validation stamp and sessionTimeout's activity stamp). Same 30 s window, same answers; a
// restart, or another instance, simply reads once more. Keyed by a hash of the session id, never the id itself.
// A verdict stamped in the session by an earlier version is still honoured within its window (read, never written).
const cleanVerdicts = new Map();
const CLEAN_VERDICT_SWEEP_SIZE = 5_000;

function verdictKey(req) {
  const sid = req?.sessionID;
  return sid ? createHash("sha256").update(`rora.accountBlock:${sid}`).digest("base64url") : null;
}

function recentlyClean(req, userId, now) {
  const verdict = cleanVerdicts.get(verdictKey(req));
  if (verdict && verdict.userId === Number(userId) && now - verdict.at <= ACCOUNT_BLOCK_CACHE_MS) return true;
  const session = req?.session || null;
  return Boolean(session)
    && session._accountBlockState === "clean"
    && Number(session._accountBlockUserId) === Number(userId)
    && now - Number(session._accountBlockAt || 0) <= ACCOUNT_BLOCK_CACHE_MS;
}

function rememberClean(req, userId, now) {
  const key = verdictKey(req);
  if (!key) return;
  if (cleanVerdicts.size >= CLEAN_VERDICT_SWEEP_SIZE) {
    for (const [k, v] of cleanVerdicts) if (now - v.at > ACCOUNT_BLOCK_CACHE_MS) cleanVerdicts.delete(k);
    if (cleanVerdicts.size >= CLEAN_VERDICT_SWEEP_SIZE) cleanVerdicts.clear();
  }
  cleanVerdicts.set(key, { userId: Number(userId), at: now });
}

async function getAccountBlock(userId) {
  // Use order+limit instead of .maybeSingle(): maybeSingle() ERRORS when more
  // than one row matches (duplicate moderation rows), which would otherwise
  // throw on every request and lock the account out permanently.
  const { data, error } = await supabase
    .from("moderation_subject_state")
    .select("visibility_state, metadata")
    .eq("subject_type", "user_profile")
    .eq("subject_id", String(userId))
    .order("updated_at", { ascending: false })
    .limit(1);

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.visibility_state !== "removed") return null;

  const meta = row.metadata || {};
  if (meta.ban_type === "suspension" && meta.suspended_until) {
    const expiresAt = new Date(meta.suspended_until);
    if (expiresAt <= new Date()) {
      await supabase
        .from("moderation_subject_state")
        .update({
          visibility_state: "visible",
          decision_state: "clean",
          metadata: { ...meta, ban_type: "expired", lifted_at: new Date().toISOString() },
          updated_at: new Date().toISOString(),
        })
        .eq("subject_type", "user_profile")
        .eq("subject_id", String(userId));
      return null;
    }

    return {
      message: "Your account has been suspended.",
      code: "account_suspended",
      suspended_until: meta.suspended_until,
      appeal_eligible: true,
    };
  }

  return {
    message: "Your account has been permanently banned.",
    code: "account_banned",
    appeal_eligible: false,
  };
}

export default async function requireAuth(req, res, next) {
  const auth = await validateSessionUser(req, res, { useCache: true });
  if (!auth.ok) {
    const code = auth.reason === "missing_account" ? "session_user_missing" : "unauthorized";
    const message = auth.reason === "missing_account"
      ? "Your account no longer exists. Please sign in again."
      : "Unauthorized";
    return res.status(401).json({ message, code });
  }

  const userId = req.user.id;
  // These exact route/method pairs remain available for an explicit recovery,
  // legal acknowledgment, account exit or birthday completion. No prefix match.
  const route = String(req.route?.path || req.path || "");
  const legalOrExit = (route === '/legal/consent-status' && req.method === 'GET')
    || (['/legal/accept', '/logout'].includes(route) && req.method === 'POST');
  const recoveryRoute = (route === "/account/deletion" && ["GET", "DELETE"].includes(req.method))
    || legalOrExit || (route === '/auth/complete-birthday' && req.method === 'POST');
  // PS-AGE-API-031 (C): an account held only because sign-up could not store
  // its store age signal may still report that signal; storing it is what
  // releases the hold. Exact route and exact reason; nothing else passes.
  const ageSignalReport = route === "/account/age-signal" && req.method === "POST";
  try {
    // REFINEMENT List 03 part 5: the account, lifecycle and legal reads are independent fresh reads (each a ~20 ms round
    // trip across the Tailnet; in sequence they were ~116 ms of every authenticated request). They start together and
    // are evaluated below in exactly the order they were before, so every refusal and every 503 is the same as before;
    // only the waiting is shared. The legal read starts only where it is consulted (not on a recovery route).
    const [eligibilityRead, lifecycleRead, legalRead] = await Promise.allSettled([
      supabase.from("rora").select(`${AGE_STATUS_COLUMNS}, eligibility_review_reason`).eq("id", userId).maybeSingle(),
      getAccountLifecycle(userId),
      recoveryRoute ? Promise.resolve(null) : getLegalStatusForUser(userId, req.user),
    ]);
    if (eligibilityRead.status === "rejected") throw eligibilityRead.reason;
    const { data: eligibility, error: eligibilityError } = eligibilityRead.value;
    if (eligibilityError) throw eligibilityError;
    if (!eligibility) return res.status(401).json({ code: "session_user_missing", message: "Please sign in again." });
    // What this account may be SHOWN, decided from the row already in hand.
    // No extra query, no cache, no session claim: the same fresh read that
    // decides whether the account may be used decides what it may receive, so
    // a corrected birthday restricts on the very next request and a stale
    // `age_band` column cannot grant anything. Read paths take this off `req`.
    req.viewerEligibility = deriveViewerEligibility(eligibility);
    if (eligibility.eligibility_review_required && !legalOrExit
      && !(ageSignalReport && eligibility.eligibility_review_reason === "store_signal_unrecorded")) {
      return res.status(403).json({ code: "eligibility_review_required", message: "Contact rora-contact@rorasocial.com to review your account eligibility." });
    }
    if (lifecycleRead.status === "rejected") throw lifecycleRead.reason;
    const lifecycle = lifecycleRead.value;
    req.accountLifecycle = lifecycle;
    if (lifecycle && !recoveryRoute) {
      return res.status(403).json({ code: "account_pending_deletion", message: "Your account is scheduled for deletion. Restore it explicitly before the deadline to resume using Rora.", pendingDeletion: { status: lifecycle.status, purgeAfter: lifecycle.purge_after } });
    }
    if (!recoveryRoute) {
      // A fresh database read also closes stale-session and legacy birthday
      // bypasses. Self-declaration remains distinct from independent assurance.
      const data = eligibility;
      if (legalRead.status === "rejected") throw legalRead.reason;
      const legal = legalRead.value;
      if (!legal.acceptedAll) return res.status(403).json({ code: "legal_acceptance_required", message: "Review the current legal documents to continue." });
      // Plaintext or sealed representation, whichever the row carries; the
      // date itself is never needed here and never decrypted on a request.
      const age = readAgeStatus(data);
      if (!age.valid) return res.status(403).json({ code: age.known ? age.code : "birthday_required", message: age.message });
    }
  } catch (error) {
    logger.error({ err: error, userId, context: "requireAuth.lifecycle" }, "Account eligibility check failed");
    return res.status(503).json({ code: "account_status_unavailable", message: "Unable to verify account status. Try again shortly." });
  }

  // PS-AGE-API-904: the daily time limit a linked parent set (Texas SCOPE
  // §509.054). Only supervised teens are checked; exits stay open (settings
  // read, parent link, legal, auth, account, report, blocks, the heartbeat).
  // When the limit can't be established for an account that may be supervised,
  // its non-exempt request is refused (503), never let through (iMac #1377 R4).
  if (!recoveryRoute) {
    const limited = await timeLimitRefusal(req, userId);
    if (limited) {
      const status = timeLimitStatus(limited);
      if (status === 503) res.set("Retry-After", "5");
      return res.status(status).json(limited);
    }
  }

  // Serve a recent "clean" verdict (kept in this process, above) without re-querying,
  // so a burst of parallel requests doesn't fan out into a query each.
  const now = Date.now();
  if (recentlyClean(req, userId, now)) {
    return next();
  }

  try {
    const accountBlock = await getAccountBlock(userId);
    if (accountBlock) {
      cleanVerdicts.delete(verdictKey(req));
      await clearSessionUser(req, res);
      return res.status(403).json(accountBlock);
    }
    rememberClean(req, userId, now);
  } catch (err) {
    logger.error(
      { err, userId, context: "requireAuth.accountBlockCheck" },
      "Failed to verify account moderation state"
    );
    // Fall back to a recent successful check rather than 503-ing every request
    // on a transient moderation-state read error. Only allow through if THIS
    // session was verified clean within the cache window.
    if (!recentlyClean(req, userId, now)) {
      return res.status(503).json({
        message: "Unable to verify account status. Try again shortly.",
        code: "account_status_unavailable",
      });
    }
  }

  next();
}

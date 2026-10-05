/**
 * THE PUBLICATION GATE — screening that happens BEFORE a post is readable.
 *
 * Every moderation hook in this codebase runs after the row is committed. The
 * integration layer says so plainly: "Write-time: called after content is
 * persisted, evaluates and applies decision." Comments are not even awaited.
 * Media is queued to a scale-to-zero worker over two un-awaited hops. So
 * "filtering" today means: publish it, then maybe take it down.
 *
 * Both stores require a method for filtering objectionable material FROM BEING
 * POSTED. This is that method, and it is deliberately narrow:
 *
 *   - it runs before the insert, on the text and the media list, which is all
 *     it needs and all it is allowed to be slow about;
 *   - it returns one of three outcomes, and the caller acts on it;
 *   - it does NOT replace the existing write-time hook. Rate abuse, flagging
 *     and the whole reactive path still run afterwards exactly as they do now.
 *     This is a gate in front of them, not a rewrite of them.
 *
 * ─── THE THREE OUTCOMES ─────────────────────────────────────────────────────
 *
 *   APPROVED  publish through the normal path. Nothing is added to the post.
 *   REJECTED  do not insert at all. The caller answers with a safe reason.
 *   HELD      insert, but not readable: the caller carries `gateBlock` into
 *             `metadata.moderationGate` and the database trigger materialises
 *             `soft_hidden` + `pending_review` in the same transaction.
 *
 * ─── WHAT MAKES IT FAIL CLOSED, WHICH IS THE POINT ──────────────────────────
 *
 * The image classifier fails open today in every mode, and the most dangerous
 * one is silent: with no `GOOGLE_VISION_API_KEY` the worker marks the job
 * `skipped` and writes NO subject-state row, so the post keeps the clean
 * baseline the text pass gave it. Nothing downstream can distinguish "scanned
 * and clean" from "never looked at". Missing credentials are not a pass, and
 * here they are not: if a submission REQUIRES a check this deployment cannot
 * perform, the outcome is HELD and the operational reason is recorded on the
 * post so an operator can see why the queue is filling up.
 *
 * ─── UNASSESSED IS NOT APPROVED ─────────────────────────────────────────────
 *
 * `gateBlock.checks` records what was actually run and what was skipped, per
 * check. A post that went through the gate before image screening existed
 * carries no gate block at all, which is a third state — never gated — and is
 * reported as such rather than as approved. Legacy content is not relabelled
 * and is not pretended to have been screened.
 */

import { recipePublicationText } from "./recipePublicationText.js";
import { logger } from "../../shared/logger.js";
import { createHash } from "node:crypto";
import * as policyService from "./policyService.js";
import { HARD_POLICY_REASONS, REASON_CODES } from "../shared/contracts.js";

export const GATE_OUTCOMES = Object.freeze({
  APPROVED: "approved",
  REJECTED: "rejected",
  HELD: "held",
});

/**
 * THE OPERATOR'S LEVER, and an honest label on each setting.
 *
 * `enforce` (the default) is the behaviour both stores ask for: a submission
 * requiring a check this deployment cannot complete is held for review.
 *
 * `observe` runs every check and records the verdict on the post, but publishes
 * anyway. It exists because turning enforcement on without image screening
 * configured sends every media post to a human queue, and an operator is
 * entitled to see that workload before they accept it. IT DOES NOT MEET THE
 * STORE REQUIREMENT and is not a shipping configuration — a post published
 * under it carries `gateMode: "observe"` so no later reader can mistake it for
 * one that passed.
 *
 * `observe` softens HOLD only. A REJECT is the floor and is not negotiable by
 * configuration: prohibited material is refused in both modes, because the
 * thing an operator might reasonably want to defer is a review queue, never
 * the publication of something that cannot be published at all.
 *
 * There is no `off`. A gate with an off switch is a gate that gets switched off.
 */
export const GATE_MODES = Object.freeze({ ENFORCE: "enforce", OBSERVE: "observe" });

export function gateMode() {
  return String(process.env.RORA_PUBLICATION_GATE || "").trim().toLowerCase() === GATE_MODES.OBSERVE
    ? GATE_MODES.OBSERVE
    : GATE_MODES.ENFORCE;
}

/** Why a submission is being held, kept separate from a policy reason code. */
export const HOLD_REASONS = Object.freeze({
  PROVIDER_UNAVAILABLE: "provider_unavailable",
  UNSUPPORTED_FORMAT: "unsupported_format",
  UNCERTAIN_RESULT: "uncertain_result",
  AWAITING_HUMAN_REVIEW: "awaiting_human_review",
});

/**
 * Whether this deployment can actually screen images right now.
 *
 * Read at call time rather than cached at import, because the answer changes
 * when an operator configures the key and nothing should need a restart to
 * notice. Deliberately does NOT probe the provider: a reachability check on a
 * request path is a timeout waiting to happen, and an unreachable provider is
 * already handled — it produces no verdict, so the submission stays held.
 */
export function imageScreeningAvailable() {
  return Boolean(
    process.env.GOOGLE_VISION_API_KEY
    && (process.env.EMBED_WORKER_URL || process.env.RORA_EMBED_WORKER_URL),
  );
}

/**
 * The revision a gate verdict is bound to: text, attachments and public recipe prose.
 *
 * The embed worker computes the same digest from the stored row
 * (`post_source_revision`) and releases a hold only when the two agree, so this
 * must stay byte-for-byte what the worker hashes.
 */
export function sourceRevisionFor({ text = "", mediaUrls = [], metadata = null } = {}) {
  const urls = (Array.isArray(mediaUrls) ? mediaUrls : []).map((item) =>
    typeof item === "string" ? item : String(item?.url || item?.image || item?.src || ""));
  const parts = [String(text || ""), urls];
  const prose = recipePublicationText(metadata);
  // Preserve the existing digest for posts without recipe prose.
  if (prose.length) parts.push(prose);
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

/** Formats the image classifier can actually assess. */
const SCANNABLE_IMAGE = /\.(jpe?g|png|webp|gif|bmp)$/i;
/** Formats nothing in this deployment can assess. Video and audio have no classifier at all. */
const UNSCANNABLE = /\.(mp4|webm|mov|m4v|avi|mkv|mp3|wav|m4a|aac|ogg|flac)$/i;

function describeMedia(mediaUrls) {
  const urls = (Array.isArray(mediaUrls) ? mediaUrls : []).map((item) =>
    typeof item === "string" ? item : String(item?.url || item?.image || item?.src || "")).filter(Boolean);
  const scannable = urls.filter((u) => SCANNABLE_IMAGE.test(new URL(u, "https://x.invalid").pathname));
  const unscannable = urls.filter((u) => UNSCANNABLE.test(new URL(u, "https://x.invalid").pathname));
  const unknown = urls.filter((u) => !scannable.includes(u) && !unscannable.includes(u));
  return { total: urls.length, scannable, unscannable, unknown };
}

/**
 * Screen a submission before it is written.
 *
 * Never throws. A gate that can fall over is a gate that takes posting with
 * it — but it does not fail OPEN either: an unexpected error holds the
 * submission and says so, because the one thing this must never do is let
 * something through because the check itself broke.
 */
export async function screenForPublication({
  text = "",
  mediaUrls = [],
  metadata = null,
  surface = "post",
  // The policy source, injectable so the decision table can be exercised
  // without a database. Production never passes it. It is the only seam in
  // here, and it exists because the alternative — a test that reshapes the
  // module to suit itself — tests something other than what ships.
  policy = policyService,
} = {}) {
  const checks = {};
  try {
    const texts = [String(text || ""), ...recipePublicationText(metadata)];
    const payload = texts.join("\n");
    // Bind the completed checks to the text, attachments and public recipe prose.
    // Legacy holds without this binding remain for a human; no backfill infers a pass.
    checks.sourceRevision = sourceRevisionFor({ text, mediaUrls, metadata });
    // The real policy reader returns an inactive empty fallback when no row
    // is active. That is unavailable configuration, not a completed check.
    // Existing injected decision-table policies need not implement this reader.
    if (typeof policy.getActivePolicy === "function") {
      const active = await policy.getActivePolicy();
      checks.policy = { active: active?.is_active === true };
      if (!checks.policy.active) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.PROVIDER_UNAVAILABLE,
          reasonCodes: [], checks, operationalError: "active_policy_unavailable",
        };
      }
    }

    // ── 1. Hard policy. Prohibited material is refused outright ────────────
    // These are the reasons that carry no review threshold anywhere else in
    // the system either — a first report quarantines on them.
    const patterns = await policy.getAutoRemovePatterns();
    checks.hardPolicy = { ran: true, patterns: patterns.length };
    for (const pattern of patterns) {
      let matched = false;
      try { const expression = new RegExp(pattern, "i"); matched = texts.some((value) => expression.test(value)); }
      catch { continue; } // an unparseable stored pattern is a config defect, not a verdict
      if (matched) {
        return {
          outcome: GATE_OUTCOMES.REJECTED,
          reasonCodes: [REASON_CODES.ILLEGAL_CONTENT],
          // Deliberately vague to the author. A precise refusal is a free
          // oracle for tuning a payload until it passes.
          safeReason: "This cannot be posted because it appears to break Rora's rules.",
          checks,
        };
      }
    }

    // ── 2. Text rules ──────────────────────────────────────────────────────
    const textEnabled = await policy.isClassifierEnabled("textPatternMatching");
    const blocklist = await policy.getTextBlocklist();
    checks.text = { ran: Boolean(textEnabled && payload), terms: blocklist.length, enabled: Boolean(textEnabled) };
    if (textEnabled && payload && blocklist.length) {
      const lowered = payload.toLowerCase();
      const hits = blocklist.filter((term) => term && lowered.includes(String(term).toLowerCase()));
      if (hits.length) {
        checks.text.hits = hits.length;
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.AWAITING_HUMAN_REVIEW,
          reasonCodes: [REASON_CODES.TARGETED_HARASSMENT],
          checks,
        };
      }
    }
    // A classifier that is enabled with nothing to match is recorded as such.
    // This is the live default — `textBlocklist: []` — and it is the difference
    // between "screened" and "a screening step ran".
    if (checks.text.ran && !blocklist.length) checks.text.vacuous = true;

    // ── 3. Media ───────────────────────────────────────────────────────────
    const media = describeMedia(mediaUrls);
    const mediaEnabled = await policy.isClassifierEnabled("mediaScanning");
    checks.media = {
      required: media.total > 0 && Boolean(mediaEnabled),
      total: media.total, scannable: media.scannable.length,
      unscannable: media.unscannable.length, unknown: media.unknown.length,
      providerAvailable: imageScreeningAvailable(),
    };

    if (checks.media.required) {
      // No classifier exists for video or audio in this codebase — the worker
      // exposes image SafeSearch and nothing else. Claiming an image scanner
      // covers them would be the false-coverage claim the brief warns about.
      if (media.unscannable.length || media.unknown.length) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.UNSUPPORTED_FORMAT,
          reasonCodes: [],
          checks,
        };
      }
      // Missing credentials are never a pass.
      if (!checks.media.providerAvailable) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.PROVIDER_UNAVAILABLE,
          reasonCodes: [],
          checks,
          operationalError: "image_screening_unconfigured",
        };
      }
      // The provider exists and the format is supported, but the verdict is
      // asynchronous and does not exist yet. An unfinished check is not a pass.
      return {
        outcome: GATE_OUTCOMES.HELD,
        holdReason: HOLD_REASONS.UNCERTAIN_RESULT,
        reasonCodes: [],
        checks,
      };
    }

    return { outcome: GATE_OUTCOMES.APPROVED, reasonCodes: [], checks };
  } catch (error) {
    logger.error({ err: error, surface, context: "screenForPublication" },
      "Publication gate failed; holding the submission");
    return {
      outcome: GATE_OUTCOMES.HELD,
      holdReason: HOLD_REASONS.UNCERTAIN_RESULT,
      reasonCodes: [],
      checks,
      operationalError: "gate_error",
    };
  }
}

/**
 * The block a held submission carries into `metadata.moderationGate`.
 *
 * The trigger reads `hold`; everything else is for the operator and for the
 * author's "why is this under review" answer. `contentRevision` is what makes a
 * late verdict safe to apply — a callback that names an older revision is about
 * bytes that are no longer published, and must not release the current ones.
 */
export function gateBlockFor(result, { contentRevision = null } = {}) {
  if (result?.outcome !== GATE_OUTCOMES.HELD) return null;
  // In `observe` the verdict is recorded and the post is published anyway. The
  // block is still written — with `hold: false`, so the trigger ignores it —
  // because the whole value of observing is being able to count afterwards what
  // enforcing would have held.
  if (gateMode() === GATE_MODES.OBSERVE) {
    return {
      hold: false,
      gateMode: GATE_MODES.OBSERVE,
      wouldHold: true,
      holdReason: result.holdReason || HOLD_REASONS.AWAITING_HUMAN_REVIEW,
      checks: result.checks || {},
      ...(result.operationalError ? { operationalError: result.operationalError } : {}),
      heldAt: new Date().toISOString(),
    };
  }
  return {
    hold: true,
    holdReason: result.holdReason || HOLD_REASONS.AWAITING_HUMAN_REVIEW,
    reasonCodes: result.reasonCodes || [],
    checks: result.checks || {},
    ...(result.operationalError ? { operationalError: result.operationalError } : {}),
    ...(contentRevision ? { contentRevision } : {}),
    heldAt: new Date().toISOString(),
  };
}

/**
 * Whether a stored post was ever gated, and what the gate concluded.
 *
 * Three answers, not two. `never_gated` is for content written before the gate
 * existed: it is not approved, it was not refused, nothing looked at it. The
 * legacy assessment plan needs to be able to count those honestly.
 */
export function gateStatusOf(metadata) {
  const block = metadata?.moderationGate;
  if (!block) return { status: "never_gated", assessed: false };
  if (block.hold === true) return { status: "held", assessed: false, holdReason: block.holdReason || null, checks: block.checks || {} };
  // Published under `observe` despite a verdict that would have held it. Not
  // approved, and counted separately so the backlog enforcing would create can
  // be measured before enforcing is turned on.
  if (block.wouldHold === true) {
    return { status: "observed_would_hold", assessed: false, holdReason: block.holdReason || null, checks: block.checks || {} };
  }
  return { status: "approved", assessed: true, checks: block.checks || {} };
}

/** Is this reason one that carries no review threshold anywhere in the system? */
export function isHardPolicyReason(reasonCode) {
  return HARD_POLICY_REASONS.has(reasonCode);
}

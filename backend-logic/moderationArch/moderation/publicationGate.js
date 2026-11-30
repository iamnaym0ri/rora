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
import { screenText, TEXT_POLICIES } from "../textSafety/textScreening.js";
import { publicTextLevel, PUBLIC_TEXT_REFUSALS } from "../textSafety/publicTextLevels.js";
import { HARD_POLICY_REASONS, REASON_CODES, SYSTEM_REASON_CODES, MEDIA_CLASSES } from "../shared/contracts.js";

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

let observeRefusedLogged = false;
export function gateMode({ env = process.env } = {}) {
  if (String(env.RORA_PUBLICATION_GATE || "").trim().toLowerCase() !== GATE_MODES.OBSERVE) return GATE_MODES.ENFORCE;
  // PS-SAFE-API-002 (owner, 29 Oct): "a single switch that publishes held
  // content must not exist" in production. `observe` is honoured only outside
  // production; there the variable is refused (logged once) and the gate enforces.
  if (String(env.NODE_ENV || "").trim().toLowerCase() === "production") {
    if (!observeRefusedLogged) {
      observeRefusedLogged = true;
      logger.error({ context: "publicationGate.mode" }, "RORA_PUBLICATION_GATE=observe is refused in production; the publication gate enforces");
    }
    return GATE_MODES.ENFORCE;
  }
  return GATE_MODES.OBSERVE;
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
 * Whether a worker exists to run video screening. The Video Intelligence
 * credential lives on the worker only (contract §5), so the API can know only
 * that a worker is configured; the worker records `unavailable_required` when
 * its credential is missing and the item stays held. Never a pass.
 */
export function videoScreeningDispatchable() {
  return Boolean(process.env.EMBED_WORKER_URL || process.env.RORA_EMBED_WORKER_URL);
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

/**
 * LEGACY classification by URL extension. Used only for an item whose
 * authoritative stage could not be read (lookup unavailable, legacy URL). It
 * can only HOLD: nothing classified this way is ever approved.
 */
const SCANNABLE_IMAGE = /\.(jpe?g|png|webp|gif|bmp)$/i;
const UNSCANNABLE = /\.(mp4|webm|mov|m4v|avi|mkv|mp3|wav|m4a|aac|ogg|flac)$/i;

function itemUrlOf(item) {
  return typeof item === "string" ? item : String(item?.url || item?.image || item?.src || "");
}

function extensionClass(url) {
  let pathname = "";
  try { pathname = new URL(url, "https://x.invalid").pathname; } catch { return "unknown"; }
  if (SCANNABLE_IMAGE.test(pathname)) return "image_by_extension";
  if (UNSCANNABLE.test(pathname)) return "unscannable_by_extension";
  return "unknown";
}

/** The default resolver, loaded lazily so the gate has no static database import. */
async function defaultResolveMedia(items, { ownerUserId }) {
  const { resolveMediaObjects } = await import("../mediaSafety/mediaObjectResolver.js");
  return resolveMediaObjects(items, { ownerUserId });
}

/**
 * Classify a submission's media. Each item is classified by the MIME its
 * bytes were verified as at staging (contract §1), found from the server's
 * own upload (`mediaObjects`) or from `media_upload_stages`. URL extension is
 * a fallback that can only hold.
 */
async function describeMedia(mediaUrls, { mediaObjects = null, ownerUserId = null, resolveMedia = defaultResolveMedia } = {}) {
  const raw = (Array.isArray(mediaUrls) ? mediaUrls : []).filter((item) => itemUrlOf(item));
  const urls = raw.map(itemUrlOf);
  let resolved = null;
  let resolverAvailable = false;
  try {
    resolved = await resolveMedia(raw, { ownerUserId });
    resolverAvailable = Array.isArray(resolved) && resolved.length === raw.length;
  } catch {
    resolved = null;
  }
  const items = raw.map((item, index) => {
    const supplied = Array.isArray(mediaObjects) ? mediaObjects[index] : null;
    const found = resolverAvailable ? resolved[index] : null;
    const object = supplied?.sha256 && supplied?.mime ? supplied : found?.object || null;
    if (object) {
      return { url: urls[index], authoritative: true, internal: true, class: object.class, mime: object.mime,
        sha256: object.sha256, objectId: object.objectId || null };
    }
    if (resolverAvailable && found && found.internal === false) {
      return { url: urls[index], authoritative: true, internal: false, class: MEDIA_CLASSES.EXTERNAL, mime: null, sha256: null, objectId: null };
    }
    return { url: urls[index], authoritative: false, internal: true, class: extensionClass(urls[index]), mime: null, sha256: null, objectId: null };
  });
  const byClass = (...classes) => items.filter((item) => classes.includes(item.class)).map((item) => item.url);
  return {
    total: items.length,
    items,
    resolverAvailable,
    images: byClass(MEDIA_CLASSES.IMAGE, MEDIA_CLASSES.ANIMATED_IMAGE),
    videos: byClass(MEDIA_CLASSES.VIDEO),
    unsupportedClass: byClass(MEDIA_CLASSES.AUDIO, MEDIA_CLASSES.PDF, MEDIA_CLASSES.TEXT),
    external: byClass(MEDIA_CLASSES.EXTERNAL),
    // Legacy buckets, for items without an authoritative stage.
    scannable: byClass("image_by_extension"),
    unscannable: byClass("unscannable_by_extension"),
    unknown: byClass("unknown", MEDIA_CLASSES.UNKNOWN),
  };
}

async function activePolicyBinding(policy) {
  if (typeof policy.getActivePolicy === "function") {
    const active = await policy.getActivePolicy();
    return { active: active?.is_active === true, versionId: active?.id || null, version: active?.version || null };
  }
  if (typeof policy.getActivePolicyId === "function") {
    try { return { versionId: (await policy.getActivePolicyId()) || null }; } catch { return { versionId: null }; }
  }
  return {};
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
  // Authoritative objects the SERVER staged for this submission, aligned with
  // `mediaUrls` ({ objectId, sha256, mime, class, bytes }). Never taken from a
  // request body. Items without one are resolved from `media_upload_stages`.
  mediaObjects = null,
  // The submitter. Resolution matches only their own objects.
  ownerUserId = null,
  // Resolver seam (tests). Defaults to the `media_upload_stages` lookup.
  resolveMedia = defaultResolveMedia,
  // Resource-backed images the submission references (Reader/Atlas/Discovery
  // Loop `resourceIds` / `coverResourceId`, a Showcase work image), as
  // `{ id, moderationStatus }`. A Resource's bytes are admitted on the
  // Resource itself (`verse_resources.moderation_status`, served only when
  // `clean`); the gate records them as gated media and holds a submission
  // that names a refused or removed one.
  resources = null,
  // The text rule of the place the post is published in (owner decision,
  // 25 Nov 2026; textSafety/textPolicy.js): "extreme" (Main, a public Verse)
  // screens the text against the extreme-only term list and REFUSES a match,
  // with no text hold; "none" (an invite-only Verse) runs no text check.
  // Media is screened the same way in both.
  textPolicy = TEXT_POLICIES.EXTREME,
  // The term-list screen (tests inject a list).
  screen = screenText,
  // Public text levels 2 and 3 (#2836): an insult aimed at someone or graphic
  // sexual language, and a text made mostly of swear words. Refused, never held.
  levels = publicTextLevel,
} = {}) {
  const checks = {};
  const textChecked = textPolicy !== TEXT_POLICIES.NONE;
  try {
    const texts = [String(text || ""), ...recipePublicationText(metadata)];
    const payload = texts.join("\n");
    // Bind the completed checks to the text, attachments and public recipe prose.
    // Legacy holds without this binding remain for a human; no backfill infers a pass.
    checks.sourceRevision = sourceRevisionFor({ text, mediaUrls, metadata });
    // The real policy reader returns an inactive empty fallback when no row
    // is active. That is unavailable configuration, not a completed check.
    // Existing injected decision-table policies need not implement this reader.
    // The verdict is bound to the policy version that produced it (contract
    // §3): a release under a different active policy re-screens.
    const binding = await activePolicyBinding(policy);
    if (typeof policy.getActivePolicy === "function") {
      checks.policy = { active: binding.active === true, versionId: binding.versionId, version: binding.version };
      if (!checks.policy.active) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.PROVIDER_UNAVAILABLE,
          reasonCodes: [], checks, operationalError: "active_policy_unavailable",
        };
      }
    } else if (binding.versionId !== undefined) {
      checks.policy = { versionId: binding.versionId };
    }

    // ── 1. Hard policy. Prohibited material is refused outright ────────────
    // These are the reasons that carry no review threshold anywhere else in
    // the system either — a first report quarantines on them.
    const patterns = textChecked ? await policy.getAutoRemovePatterns() : [];
    checks.hardPolicy = textChecked ? { ran: true, patterns: patterns.length } : { ran: false, textPolicy };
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

    // ── 2. Text rules ──────────────────────────────────────────────────
    // The extreme-only list (identity slurs, hate speech aimed at a protected
    // group, violent or terroristic threats, harassment urging self-harm,
    // child-exploitation solicitation): a match is refused. Ordinary
    // swearing is not on it. The policy's `textBlocklist` no longer holds a
    // post; it remains a post-write review signal (decisionService.js).
    if (!textChecked) {
      checks.text = { ran: false, textPolicy };
    } else {
      const verdict = payload.trim() ? screen(texts) : { decision: "allow", matched: [], versions: [] };
      checks.text = { ran: Boolean(payload.trim()), textPolicy, lists: verdict.versions || [] };
      if (verdict.decision === "refuse") {
        checks.text.hits = verdict.matched.length;
        return {
          outcome: GATE_OUTCOMES.REJECTED,
          reasonCodes: [REASON_CODES.TARGETED_HARASSMENT],
          safeReason: "This cannot be posted because it appears to break Rora's rules.",
          checks,
        };
      }
      // Levels 2 and 3 (#2836), for text the extreme list allows: refused
      // with the level's own wording (the author sees why), never held.
      const level = verdict.decision === "allow" && levels ? levels(texts) : null;
      if (level) {
        checks.text.level = level.refusal;
        checks.text.levelRule = level.rule;
        checks.text.levelVersion = level.version;
        return {
          outcome: GATE_OUTCOMES.REJECTED,
          reasonCodes: [level.refusal === PUBLIC_TEXT_REFUSALS.LESS_SWEARING ? REASON_CODES.OTHER
            : level.rule === "sexual" ? REASON_CODES.ADULT_POLICY_VIOLATION : REASON_CODES.TARGETED_HARASSMENT],
          safeReason: level.message,
          refusal: level.refusal,
          checks,
        };
      }
      // A hold-tier entry means the same here as on every other surface: held
      // for a person. The only one left is the operator's nonsense hold canary
      // (terms/operator.json), so no real text is ever held.
      if (verdict.decision === "hold") {
        checks.text.hits = verdict.matched.length;
        return { outcome: GATE_OUTCOMES.HELD, holdReason: HOLD_REASONS.AWAITING_HUMAN_REVIEW,
          reasonCodes: [REASON_CODES.TARGETED_HARASSMENT], checks };
      }
    }

    // ── 3. Media ───────────────────────────────────────────────────────────
    const media = await describeMedia(mediaUrls, { mediaObjects, ownerUserId, resolveMedia });
    const mediaEnabled = await policy.isClassifierEnabled("mediaScanning");
    checks.media = {
      // D-005: media is ALWAYS a required check when present. A policy with
      // `mediaScanning: false` used to approve media unscreened and skip the
      // queue — a single fail-open lever. Disabling scanning now holds.
      required: media.total > 0,
      policyEnabled: Boolean(mediaEnabled),
      total: media.total, scannable: media.scannable.length,
      unscannable: media.unscannable.length, unknown: media.unknown.length,
      images: media.images.length, videos: media.videos.length,
      unsupportedClass: media.unsupportedClass.length, external: media.external.length,
      authoritative: media.items.filter((item) => item.authoritative).length,
      // Bound to the exact bytes (contract §3): a release for different
      // digests, a stale job or an edited attachment cannot inherit this.
      digests: media.items.map((item) => item.sha256 || null),
      objects: media.items.map(({ objectId, sha256, mime, class: cls }) => ({ objectId, sha256, mime, class: cls })),
      providerAvailable: imageScreeningAvailable(),
      videoDispatchable: videoScreeningDispatchable(),
    };
    if (!media.resolverAvailable && media.total > 0) checks.media.resolver = "unavailable";

    // Resource images count as gated media (their admission is the Resource's).
    if (Array.isArray(resources) && resources.length) {
      const statuses = resources.map((entry) => String(entry?.moderationStatus || entry?.moderation_status || "unknown").toLowerCase());
      checks.resources = {
        total: statuses.length,
        clean: statuses.filter((status) => status === "clean").length,
        pending: statuses.filter((status) => status === "pending").length,
        refused: statuses.filter((status) => status !== "clean" && status !== "pending").length,
      };
      if (checks.resources.refused) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.AWAITING_HUMAN_REVIEW,
          reasonCodes: [SYSTEM_REASON_CODES.SCREENING_UNAVAILABLE],
          checks,
        };
      }
    }

    if (checks.media.required) {
      // An outside URL was never staged, so nothing can screen or serve it
      // under Rora's byte authority. It never bypasses admission: it waits for
      // a person and is never auto-released (reason codes block release).
      if (media.external.length) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.AWAITING_HUMAN_REVIEW,
          reasonCodes: [SYSTEM_REASON_CODES.EXTERNAL_MEDIA_UNVERIFIED],
          checks,
        };
      }
      // Audio, PDF and text have no automated check at launch (contract §1).
      // Declared, held for a person, never auto-released.
      if (media.unsupportedClass.length) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.AWAITING_HUMAN_REVIEW,
          reasonCodes: [SYSTEM_REASON_CODES.UNSUPPORTED_MEDIA_CLASS],
          checks,
        };
      }
      if (!mediaEnabled) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.PROVIDER_UNAVAILABLE,
          reasonCodes: [],
          checks,
          operationalError: SYSTEM_REASON_CODES.REQUIRED_CAPABILITY_UNAVAILABLE,
        };
      }
      // Items with no authoritative stage keep the legacy rule: by extension,
      // and anything that is not plainly an image waits as unsupported.
      if (media.unscannable.length || media.unknown.length) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.UNSUPPORTED_FORMAT,
          reasonCodes: [],
          checks,
        };
      }
      // Missing credentials are never a pass.
      if ((media.images.length || media.scannable.length) && !checks.media.providerAvailable) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.PROVIDER_UNAVAILABLE,
          reasonCodes: [],
          checks,
          operationalError: "image_screening_unconfigured",
        };
      }
      if (media.videos.length && !checks.media.videoDispatchable) {
        return {
          outcome: GATE_OUTCOMES.HELD,
          holdReason: HOLD_REASONS.PROVIDER_UNAVAILABLE,
          reasonCodes: [],
          checks,
          operationalError: "video_screening_unconfigured",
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

/** Hold reasons the worker may resolve on its own after a complete clean scan. */
export const AUTOMATED_HOLD_REASONS = Object.freeze([
  HOLD_REASONS.UNCERTAIN_RESULT,
  HOLD_REASONS.PROVIDER_UNAVAILABLE,
  HOLD_REASONS.UNSUPPORTED_FORMAT,
]);

/**
 * Which stage a gate hold is in, for the owner's "checking" vs "awaiting
 * review" (contract §4.3). Mirrors the SQL `rora_publication_gate_auto_
 * releasable_v1`: only a block the worker could release is `automated`;
 * anything with reason codes, a gate error or a human hold reason is `human`.
 */
/**
 * Hold reasons released by the database with no person, other than by the worker (PS-FUNC-ADMIN-069): a Reader work
 * held only for its claimed files (migration 27, `awaiting_attached_file`) is released by 27's rule when every file
 * clears and removed when one is refused. It is "checking" for its stage, NOT a worker auto-release reason, so it is
 * deliberately absent from AUTOMATED_HOLD_REASONS (which mirrors the worker's SQL).
 */
export const FILE_CHECK_HOLD_REASONS = Object.freeze(["awaiting_attached_file"]);

export function holdStageOf(block) {
  if (!block || typeof block !== "object") return "human";
  const codes = Array.isArray(block.reasonCodes) ? block.reasonCodes : [];
  // A gate error, or a required check this deployment has switched off, waits
  // for a person: no worker will complete it.
  if (codes.length || ["gate_error", "required_capability_unavailable"].includes(block.operationalError)) return "human";
  if (FILE_CHECK_HOLD_REASONS.includes(block.holdReason)) return "automated";
  return AUTOMATED_HOLD_REASONS.includes(block.holdReason) ? "automated" : "human";
}

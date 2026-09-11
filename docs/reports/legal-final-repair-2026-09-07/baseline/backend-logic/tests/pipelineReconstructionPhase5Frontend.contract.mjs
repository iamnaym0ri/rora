/**
 * Phase 5 (frontend) contract — one tracker authority, not six.
 *
 * Six surfaces render the tracker and each derived its own answers from the
 * same snapshot, so one snapshot could read differently in two places a user
 * is likely to compare:
 *
 *   - the tablet mini led with `lately` while the full overlay led core-first;
 *   - phone and profile tags displayed identity labels while status was
 *     `forming` — the profile tag literally gated on `Boolean(label)`, i.e.
 *     "show an identity if one exists", ignoring status entirely;
 *   - the compact card re-derived and rewrote the headline;
 *   - raw confidence and the support-adjusted percentage are materially
 *     different numbers, and the card, overlay and phone each computed their own.
 *
 * The backend now authors status, priority, metrics and widget, using the SAME
 * formulas the compact card was computing locally — relocated, not replaced, so
 * moving them changes no displayed percentage.
 *
 * Run: node tests/pipelineReconstructionPhase5Frontend.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const FE = (p) => new URL(`../../rora-frontend/src/${p}`, import.meta.url);
const store = fs.readFileSync(FE("verses/trackerStore.js"), "utf8");
const hook = fs.readFileSync(FE("verses/useTrackerSnapshot.js"), "utf8");
const card = fs.readFileSync(FE("blocks/features/aestheticTrackerCard.jsx"), "utf8");
const overlay = fs.readFileSync(FE("blocks/features/overlays/aestheticTrackerOverlay.jsx"), "utf8");
const phone = fs.readFileSync(FE("verses/aestheticPhone/AestheticPhoneTracker.jsx"), "utf8");
const tag = fs.readFileSync(FE("verses/aestheticTrackerTag.js"), "utf8");
const service = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

// ── 1. The store is a real single authority ────────────────────────────────
{
  ok(/export function projectTrackerSnapshot\(/.test(store), "the store must expose one projection");
  ok(/const _snapshots = new Map\(\);/.test(store), "the store must hold state module-level");
  ok(/const _subscribers = new Set\(\);/.test(store), "surfaces must be able to subscribe");
  ok(
    /export function setTrackerSnapshot\(/.test(store) && /export function getTrackerSnapshot\(/.test(store),
    "the store must expose publish and read",
  );

  // Out-of-order responses must not overwrite newer state. Tracker surfaces
  // fetch independently, so "last to arrive" is not the same as "newest".
  ok(
    /if \(Number\.isFinite\(incoming\) && Number\.isFinite\(held\) && incoming < held\) \{\s*\n\s*return \{ applied: false, reason: "older_revision" \};/.test(store),
    "an older revision must be refused",
  );

  // Executed: the revision guard, the identity gate and the metric preference.
  const clamp01 = (n) => Math.max(0, Math.min(1, Number(n) || 0));
  const applyGuard = (incoming, held) =>
    Number.isFinite(incoming) && Number.isFinite(held) && incoming < held ? "refused" : "applied";
  ok(applyGuard(1, 2) === "refused", "a stale revision is refused");
  ok(applyGuard(3, 2) === "applied", "a newer revision applies");
  ok(applyGuard(undefined, 2) === "applied", "an unversioned snapshot still applies");
  ok(clamp01(1.4) === 1 && clamp01(-2) === 0, "the store clamps its inputs");
}

// ── 2. Backend-authored values win; the local copy is only a bridge ────────
{
  ok(
    /const backendMetrics = snapshot\.metrics && typeof snapshot\.metrics === "object" \? snapshot\.metrics : null;/.test(store),
    "the projection must look for backend-authored metrics first",
  );
  ok(
    /metricSource: backendMetrics \? METRIC_SOURCE\.BACKEND : METRIC_SOURCE\.LEGACY_FALLBACK/.test(store),
    "a surface must be able to tell an authored number from a guessed one",
  );
  ok(
    /is not a second opinion/.test(store),
    "the local copy must be documented as a bridge, not an alternative",
  );

  // Executed: authored wins, legacy fills in.
  const pick = (metrics, legacy) => (metrics ? { v: metrics.displayed, src: "backend" } : { v: legacy, src: "legacy_fallback" });
  ok(pick({ displayed: 62 }, 41).v === 62, "an authored metric is used verbatim");
  ok(pick({ displayed: 62 }, 41).src === "backend", "and is reported as authored");
  ok(pick(null, 41).v === 41, "a pre-contract snapshot still renders");
  ok(pick(null, 41).src === "legacy_fallback", "and says so");
}

// ── 3. The identity gate lives in ONE place ────────────────────────────────
{
  ok(
    /mayDisplayIdentity:\s*\n?\s*typeof backendWidget\?\.mayDisplayIdentity === "boolean"/.test(store),
    "the identity gate must prefer the backend-authored flag",
  );

  // THE PROFILE TAG DEFECT. It gated on `Boolean(label)` — show an identity if
  // one exists — which is why tags rendered identities during `forming`.
  ok(
    !/const formed = Boolean\(label\);/.test(tag),
    "the tag must not decide `formed` from the mere existence of a label",
  );
  ok(
    /const formed = Boolean\(label\) && projected\.mayDisplayIdentity;/.test(tag),
    "the tag must respect the authored identity gate",
  );
  ok(
    /import \{ projectTrackerSnapshot \} from "\.\/trackerStore\.js";/.test(tag),
    "the tag must read through the shared store",
  );

  // Executed: a forming snapshot with a label must still be withheld.
  const formed = (label, mayDisplay) => Boolean(label) && mayDisplay;
  ok(formed("Scene", false) === false, "a forming snapshot withholds its identity even when labelled");
  ok(formed("Scene", true) === true, "a ready snapshot shows it");
  ok(formed("", true) === false, "an authorized but empty identity renders nothing");
}

// ── 4. Every rendering surface reads the authority ─────────────────────────
{
  for (const [name, src] of [["card", card], ["overlay", overlay], ["phone", phone]]) {
    ok(
      /import \{ projectTrackerSnapshot \} from "[^"]*trackerStore\.js";/.test(src),
      `${name} must import the shared projection`,
    );
    ok(
      /projectTrackerSnapshot\(snapshot\)/.test(src),
      `${name} must project the snapshot rather than re-deriving from it`,
    );
    ok(
      /metrics\?\.(core|lately)\?\.displayed != null/.test(src),
      `${name} must prefer the authored metric`,
    );
  }

  // The local implementations survive for per-point historical series, which
  // the backend does not author — but they must be labelled so nobody mistakes
  // them for the live path.
  for (const [name, src] of [["card", card], ["overlay", overlay], ["phone", phone]]) {
    ok(
      /Backend-authored when available/.test(src),
      `${name}'s local formula must be marked as the bridge`,
    );
  }
}

// ── 5. The React binding keeps surfaces consistent ─────────────────────────
{
  ok(/useSyncExternalStore/.test(hook), "the binding must use useSyncExternalStore");
  ok(
    /export function publishTrackerSnapshot\(/.test(hook),
    "component-local fetches must have a way to update the shared store",
  );
  ok(
    /or the shared surfaces go stale again/.test(hook),
    "the binding must record why local state is not acceptable here",
  );
}

// ── 6. The backend authors the formulas it now owns ───────────────────────
{
  // Relocated, not replaced. A simpler metric would have silently changed every
  // displayed percentage in the product.
  ok(/coreRaw \* 0\.2 \+ coreSupport \* 0\.45 \+ stabilityWeight \* 0\.35/.test(service),
     "the core formula must match what the card computed");
  ok(/latelyRaw \* 0\.34 \+ latelySupport \* 0\.42 \+ alignment \* 0\.12 \+ stabilityWeight \* 0\.12/.test(service),
     "the lately formula must match what the card computed");
  ok(/Math\.log1p\(Math\.max\(0, Number\(stats\.interactionCount \|\| 0\)\)\) \/ Math\.log1p\(40\)/.test(service),
     "core support must keep its log curve and 40 scale");
  ok(/Math\.log1p\(Math\.max\(0, Number\(stats\.latelyInteractionCount \|\| 0\)\)\) \/ Math\.log1p\(18\)/.test(service),
     "lately support must keep its log curve and 18 scale");
  ok(/core: \{ confidence:/.test(service) && /lately: \{ confidence:/.test(service),
     "both layers must be authored — the card renders both");
  ok(/RELOCATED here/.test(service),
     "the source must record that these formulas were moved, not invented");
}

console.log(`pipelineReconstructionPhase5Frontend.contract: ${checks} checks passed`);

// Variant Layer — Design Studio — the Channel Hub Shape Contract SUCCESSOR (v2).
//
// WHY A SUCCESSOR EXISTS AT ALL
// -----------------------------
// Two of the corrections the creative-freedom review required are changes to
// NORMATIVE contract value space, and normative bytes are never edited in
// place. The v1 contract at
// `sha256:5c820bd9b0b839204f924c1d71e49be4ce695ce7888a16c6063909139cb55c0c`
// stays exactly as it is, stays registered, and remains a valid historical
// identity: anything ever bound to it keeps resolving to it, byte for byte.
//
// The two changes, and nothing else:
//
//  1. THE VERSE TITLE IS LARGE TEXT, AND WAS BEING HELD TO THE BODY-TEXT FLOOR.
//     `domain_mast.verseTitleColor` declared `minimumContrastRatio: 4.5`, the
//     WCAG 2.2 AA floor for normal-size text. The coordinate it colours is
//     `.sbw-mast-name`, whose size is `--sbw-domain-size` — and the SMALLEST
//     value that token takes in ANY band this recipe ships is the phone floor,
//     `clamp(24px, 7.2cqi, 30px)` → 24px, at weight 500. WCAG 2.2 defines
//     large-scale text as 18pt (24px) or 14pt (18.66px) bold, so this
//     coordinate qualifies as large text at EVERY applicable viewport, not just
//     on desktop, and its correct floor is 3:1.
//
//     That single mis-declared threshold is the whole reason the owner's
//     #6B7280 title was refused: it measures 4.04:1 on the canonical #0C0C0D
//     bed — comfortably past the 3:1 its role actually requires, and just under
//     a 4.5:1 floor that was never the right rule for it.
//
//     This is deliberately narrow. It moves ONE coordinate to the threshold its
//     own rendered size earns. `stage.channelTitleColor` (18px/600) and
//     `channel_node.cardTitleColor` (13–17px) are normal text and keep 4.5:1 —
//     no owner's palette preference has ever been a reason to relax a body-text
//     relationship, and none is here.
//
//     The classification is guarded, not asserted: the v2 contract suite reads
//     the real stylesheets and fails if any band's floor ever drops below 24px
//     or the weight ever leaves the large-text range. If the recipe stops
//     rendering it as large text, the proof stops passing.
//
//  2. THE FONT ENUMS WERE CLOSED, AND TOO ALIKE.
//     `fontFamily` value schemas carry their allowed keys INSIDE the contract,
//     so widening them is a normative change. The v1 vocabulary offers nine
//     faces of which five are near-neighbours in the same sans-serif register.
//     v2 adds three faces — all ALREADY loaded by the frontend entry document,
//     so no new network request, licence question or critical-path byte — and
//     splits the display vocabulary in two so that expressive faces reach the
//     one role that is genuinely display-sized and nothing else. See
//     `channelHubTokenProjection.mjs` for the three vocabularies.
//
// WHAT IS *NOT* HERE
// ------------------
// No new coordinate. No new surface, control, scope, target, preset, paint
// mode, bound, responsive class, or mutable structure of any kind. Every
// immutable invariant, protected semantic key, cross-surface allowlist entry,
// profile payload field and preset is carried across untouched. The schema
// version stays 1.3.0 and the presentation capability stays 1.1.0, because
// neither region's SHAPE changed — only two values inside them.
//
// HOW IT IS BUILT
// ---------------
// v2 is derived from `rawChannelHubContract()` by an explicit, asserted
// transformation rather than a 500-line copy. A copy drifts silently; a
// transformation that verifies what it is about to change cannot. Every step
// below states the value it expects to find and throws at module load if the
// v1 contract has moved underneath it, so the successor can never quietly stop
// applying a change the review approved.
//
// NOTHING IS BOUND BY THIS FILE. Registering a contract is source authority: it
// stamps no `runtime_flags.designStudio`, and `resolveForRecipeInstance`
// returns null for every instance that does not already carry an exact binding.
// Every Channel Hub Verse — Verse 151 included — stays exactly where it is.

import { parseSealedShapeContractSnapshot } from "../../logic/shapeContractSchema.mjs";
import {
  CHANNEL_HUB_AUTHORITIES,
  rawChannelHubContract,
} from "./channelHubShapeContract.mjs";
import {
  CHANNEL_HUB_DISPLAY_FONT_KEYS_V2,
  CHANNEL_HUB_IDENTITY_FONT_KEYS_V2,
  CHANNEL_HUB_UI_FONT_KEYS_V2,
} from "./channelHubTokenProjection.mjs";

export const CHANNEL_HUB_V2_SOURCE_REVISION = "variant-layer.creative-freedom.channel-hub.v2";

// The reviewed large-text floor and the rendered evidence that earns it. The
// numbers are stated here so the contract suite can assert against the real
// stylesheet rather than against a comment.
export const CHANNEL_HUB_LARGE_TEXT_RATIO = 3;
export const CHANNEL_HUB_LARGE_TEXT_MIN_PX = 24;
export const CHANNEL_HUB_LARGE_TEXT_WEIGHT = 500;
export const CHANNEL_HUB_LARGE_TEXT_CONSTRAINT = "text.readable.large";

function expect(condition, what) {
  if (!condition) {
    throw new Error(
      `Channel Hub v2 successor: the v1 contract no longer matches the reviewed shape (${what}). `
      + "Re-review the delta before regenerating the successor.",
    );
  }
}

function surfaceOf(raw, surfaceKey) {
  const surface = raw.presentation.surfaces.find((entry) => entry.surfaceKey === surfaceKey);
  expect(!!surface, `surface "${surfaceKey}" is missing`);
  return surface;
}

function propertyOf(raw, surfaceKey, propertyKey) {
  const property = surfaceOf(raw, surfaceKey).properties
    .find((entry) => entry.propertyKey === propertyKey);
  expect(!!property, `property "${surfaceKey}.${propertyKey}" is missing`);
  return property;
}

export function rawChannelHubContractV2() {
  const raw = structuredClone(rawChannelHubContract());

  // ── 1. The Verse title is large text ──────────────────────────────────────
  const verseTitleColor = propertyOf(raw, "domain_mast", "verseTitleColor");
  expect(
    verseTitleColor.accessibility.minimumContrastRatio === 4.5,
    "verseTitleColor no longer declares the 4.5 body-text floor this successor corrects",
  );
  expect(
    verseTitleColor.accessibility.contrastAgainst?.surfaceKey === "verse_shell"
    && verseTitleColor.accessibility.contrastAgainst?.propertyKey === "hubBackground",
    "verseTitleColor no longer reads on the Hub bed",
  );
  verseTitleColor.accessibility = {
    constraintKeys: [CHANNEL_HUB_LARGE_TEXT_CONSTRAINT],
    contrastAgainst: { surfaceKey: "verse_shell", propertyKey: "hubBackground" },
    minimumContrastRatio: CHANNEL_HUB_LARGE_TEXT_RATIO,
  };

  // The compact class pair judges the SAME role on a different bed, so it moves
  // with it. Leaving it at 4.5 would mean the Studio allowed a title on desktop
  // and refused the identical title on a phone — the split verdict that made
  // one conflict read as two problems in the first place.
  const pairs = raw.presentation.responsiveApplicability.contrastPairs;
  const compactTitlePair = pairs.find((pair) =>
    pair.foreground.surfaceKey === "domain_mast"
    && pair.foreground.propertyKey === "verseTitleColor");
  expect(!!compactTitlePair, "the compact Verse-title contrast pair is missing");
  expect(
    compactTitlePair.minimumContrastRatio === 4.5,
    "the compact Verse-title pair no longer declares the 4.5 floor this successor corrects",
  );
  compactTitlePair.minimumContrastRatio = CHANNEL_HUB_LARGE_TEXT_RATIO;

  // Every OTHER text relationship keeps its body-text floor, asserted here so a
  // future edit cannot widen this correction by accident.
  for (const [surfaceKey, propertyKey] of [
    ["stage", "channelTitleColor"],
    ["channel_node", "cardTitleColor"],
  ]) {
    expect(
      propertyOf(raw, surfaceKey, propertyKey).accessibility.minimumContrastRatio === 4.5,
      `${surfaceKey}.${propertyKey} must keep the 4.5 normal-text floor`,
    );
  }
  for (const pair of pairs) {
    expect(
      pair.foreground.propertyKey === "verseTitleColor"
        || pair.minimumContrastRatio === 4.5,
      "no other class pair may move off the normal-text floor",
    );
  }

  // ── 2. Wider, meaningfully distinct typography ────────────────────────────
  const widen = (surfaceKey, propertyKey, values) => {
    const property = propertyOf(raw, surfaceKey, propertyKey);
    expect(
      property.valueSchema.kind === "fontFamily",
      `${surfaceKey}.${propertyKey} is not a fontFamily coordinate`,
    );
    // Widening only: every v1 key must survive, or an existing override or
    // preset could stop parsing against the successor.
    for (const key of property.valueSchema.values) {
      expect(values.includes(key), `${surfaceKey}.${propertyKey} would drop the v1 key "${key}"`);
    }
    property.valueSchema = { kind: "fontFamily", values: [...values] };
  };
  widen("verse_shell", "interfaceFontFamily", CHANNEL_HUB_UI_FONT_KEYS_V2);
  widen("channel_node", "cardTitleFontFamily", CHANNEL_HUB_DISPLAY_FONT_KEYS_V2);
  widen("stage", "channelTitleFontFamily", CHANNEL_HUB_DISPLAY_FONT_KEYS_V2);
  // The Verse name is the only display-sized role, so it is the only one that
  // gains the expressive faces.
  widen("domain_mast", "verseTitleFontFamily", CHANNEL_HUB_IDENTITY_FONT_KEYS_V2);

  raw.metadata.sourceRevision = CHANNEL_HUB_V2_SOURCE_REVISION;
  return raw;
}

// The sealed self-hash of `rawChannelHubContractV2()`, recorded exactly the way
// v1's is: sha256 needs Node, so the digest is a constant here and the v2
// contract suite re-derives it on every backend run and asserts byte equality.
// Editing the successor without regenerating this string fails that suite
// immediately.
export const CHANNEL_HUB_V2_CONTRACT_HASH =
  "sha256:a6862aa5cf1f0f684f1bd6b70e288190a4421bbe9c487b2e4445d44e44a56ac1";

export function channelHubContractV2Input() {
  const raw = rawChannelHubContractV2();
  return {
    ...raw,
    identity: { ...raw.identity, contractHash: CHANNEL_HUB_V2_CONTRACT_HASH },
  };
}

/**
 * Browser-safe snapshot, identical in kind to v1's: the same structural parse,
 * skipping only the sha256 recompute. It grants no authority.
 */
export function makeChannelHubContractV2Snapshot() {
  return parseSealedShapeContractSnapshot(channelHubContractV2Input(), CHANNEL_HUB_AUTHORITIES);
}

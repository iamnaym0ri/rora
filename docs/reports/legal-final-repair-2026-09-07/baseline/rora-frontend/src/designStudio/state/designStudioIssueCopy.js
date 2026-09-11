// Variant Layer — Design Studio — issue copy.
//
// Everything the owner reads about a blocked value is composed here, from the
// structured issue model plus the recipe's own label dictionary. Two rules:
//
//   1. NAME THE THINGS, not the machinery. "Verse title colour blends into Hub
//      background" tells someone which two values conflict and which one to
//      move. "The minimum guaranteed contrast across the complete paint is
//      below the contract floor" is true and tells them nothing.
//   2. TECHNICAL DETAIL IS AVAILABLE, NEVER LEADING. The stable diagnostic code
//      and the exact rule stay reachable — support and tests need them — behind
//      a disclosure, under the plain sentence.
//
// This module holds no recipe vocabulary of its own: every surface and property
// name comes back through the injected `copy` adapter, so a different recipe
// produces different prose from the same code path.

import { DESIGN_ISSUE_CLASSES } from "../core/logic/designIssues.mjs";

// The reviewed semantic role each threshold belongs to. The threshold is a
// property of the ROLE, never of the owner's palette — which is exactly why a
// large display title may use 3:1 while body text may not.
const RELATIONSHIP_COPY = Object.freeze({
  "text.readable": {
    noun: "text",
    rule: "Normal-size text must reach 4.5:1 against the surface it sits on (WCAG 2.2 AA, 1.4.3).",
  },
  "text.readable.large": {
    noun: "large display text",
    rule:
      "Large-scale text may use 3:1 (WCAG 2.2 AA, 1.4.3). This value qualifies because its "
      + "smallest rendered size across every layout this recipe supports is still large text.",
  },
  "signal.distinct": {
    noun: "state marker",
    rule:
      "A control or state that colour identifies must reach 3:1 against what surrounds it "
      + "(WCAG 2.2 AA, 1.4.11). Shape, label and count cues are kept as well, so the state is "
      + "never carried by colour alone.",
  },
});

function relationshipCopy(relationshipKey) {
  return RELATIONSHIP_COPY[relationshipKey] || RELATIONSHIP_COPY["text.readable"];
}

function formatRatio(ratio) {
  if (typeof ratio !== "number") return null;
  // One decimal is the resolution a person can act on; the model keeps two.
  return `${ratio.toFixed(1)}:1`;
}

/**
 * The complete owner-facing view model for one issue.
 *
 * `resolveCoordinate` is injected rather than constructed: only the contract
 * knows which `labelKey` a coordinate carries, and this module must stay free
 * of every recipe, surface and property name. It returns
 * `{ label, surfaceLabel, sectionId }` for a `{ surfaceKey, propertyKey }`.
 *
 * @param {object}   issue             a `buildDesignIssues` entry
 * @param {object}   copy              the recipe copy adapter
 * @param {Function} resolveCoordinate contract-driven coordinate → labels
 */
export function describeIssue({ issue, copy, resolveCoordinate }) {
  const relationship = relationshipCopy(issue.relationshipKey);
  const self = resolveCoordinate({
    surfaceKey: issue.surfaceKey,
    propertyKey: issue.propertyKey,
  });
  const subject = self?.label || "This value";
  const beds = issue.observations.map((observation) => {
    const resolved = observation.background ? resolveCoordinate(observation.background) : null;
    return {
      text: resolved?.label || "the surface behind it",
      surface: resolved?.surfaceLabel || null,
      sectionId: resolved?.sectionId || null,
      coordinate: observation.background,
      classKey: observation.classKey,
      backgroundKind: observation.backgroundKind,
      measuredRatio: observation.measuredRatio,
      requiredRatio: observation.requiredRatio,
      classLabel: observation.classKey ? copy.label(`class.${observation.classKey}`) : null,
    };
  });
  // Two classes landing on one bed name it once. The owner is told where the
  // value fails, not how many declarations happen to say so.
  const uniqueBeds = [];
  for (const bed of beds) {
    if (!uniqueBeds.some((entry) => entry.text === bed.text)) uniqueBeds.push(bed);
  }
  const bedNames = uniqueBeds.map((bed) => `“${bed.text}”`);
  const bedPhrase = bedNames.length === 0
    ? "the surface behind it"
    : bedNames.length === 1
      ? bedNames[0]
      : `${bedNames.slice(0, -1).join(", ")} and ${bedNames[bedNames.length - 1]}`;

  if (issue.indeterminate) {
    return {
      tone: "ind",
      headline: "Can’t be checked yet",
      // Fail-closed is a promise, not a fault: the Studio never claims a
      // combination is readable when it cannot prove it.
      sentence:
        `“${subject}” sits on a surface that isn’t fully opaque, so its readability can’t be `
        + "measured. The preview keeps rendering; applying stays blocked until it resolves.",
      measurement: null,
      gradientNote: null,
      rule: relationship.rule,
      beds: uniqueBeds,
      classKey: issue.classKey,
    };
  }

  const isDistinction = issue.classKey === DESIGN_ISSUE_CLASSES.DISTINCTION;
  const gradient = issue.observations.some((entry) => entry.backgroundKind === "gradient");
  return {
    tone: "bad",
    headline: isDistinction ? "Hard to tell apart" : "Hard to read",
    sentence: isDistinction
      ? `“${subject}” is too close to ${bedPhrase}, so it stops standing out.`
      : `“${subject}” blends into ${bedPhrase}.`,
    measurement: issue.measuredRatio === null
      ? null
      : {
        currentLabel: issue.measuredIsLowerBound ? "Lowest contrast" : "Current contrast",
        current: formatRatio(issue.measuredRatio),
        needed: formatRatio(issue.requiredRatio),
      },
    // A gradient's number is a guaranteed floor across the whole ramp, not a
    // reading at one point, and saying so is the difference between a person
    // trusting the number and doubting it.
    gradientNote: gradient
      ? "Part of the gradient behind it comes too close — the number above is the worst point across the whole blend, not just its two colours."
      : null,
    rule: relationship.rule,
    roleNoun: relationship.noun,
    beds: uniqueBeds,
    classKey: issue.classKey,
  };
}

// ── Repair action labels ────────────────────────────────────────────────────
// Plain verbs. Each one creates an ordinary, undoable draft operation — nothing
// here is applied for the owner, and no second property is ever touched.

export const REPAIR_LABELS = Object.freeze({
  "repair.lighter": "Use nearest readable lighter shade",
  "repair.darker": "Use nearest readable darker shade",
  "repair.white": "Try white",
  "repair.black": "Try black",
});

export function repairLabel(actionKey) {
  return REPAIR_LABELS[actionKey] || "Use suggested colour";
}

// ── Whole-draft status ──────────────────────────────────────────────────────

export function issueClassNoun(classKey, count) {
  const plural = count === 1 ? "" : "s";
  if (classKey === DESIGN_ISSUE_CLASSES.READABILITY) return `${count} readability issue${plural}`;
  if (classKey === DESIGN_ISSUE_CLASSES.DISTINCTION) {
    return `${count} state-distinction issue${plural}`;
  }
  return `${count} contract issue${plural}`;
}

/**
 * The one sentence the review footer states while Apply is blocked. It has to
 * do two jobs at once: say what is wrong, and say plainly that exploring is
 * still safe — because the whole point is that preview is experimentation.
 */
export function blockingFooterCopy({ total, readability, distinction, contract }) {
  if (total === 0) return null;
  const parts = [];
  if (readability > 0) parts.push(issueClassNoun(DESIGN_ISSUE_CLASSES.READABILITY, readability));
  if (distinction > 0) parts.push(issueClassNoun(DESIGN_ISSUE_CLASSES.DISTINCTION, distinction));
  if (contract > 0) parts.push(issueClassNoun(DESIGN_ISSUE_CLASSES.CONTRACT, contract));
  const head = total === 1 ? "1 design issue" : `${total} design issues`;
  return {
    head,
    breakdown: parts.join(" · "),
    sub: total === 1
      ? "One combination is hard to read or tell apart. Your preview is safe to explore — this has to be fixed before applying."
      : `${total} combinations are hard to read or tell apart. Your preview is safe to explore — these have to be fixed before applying.`,
  };
}

// Variant Layer — Design Studio — owner-facing issue model.
//
// The resolver's job is to be exactly right. This module's job is to be
// understandable, and those are not the same output.
//
// The resolver emits ONE diagnostic per declared relationship, which is
// correct: a Verse title that reads on the wide Hub bed and on the compact
// shared bed genuinely has two declared relationships, and both must be judged.
// But an owner who typed one colour into one field did not create two problems.
// They created one, and the honest thing to tell them is "this colour is hard
// to read — here are the two places it lands", not "2 checks failing" twice
// over with identical wording.
//
// So the grouping key is the FOREGROUND COORDINATE: the thing the owner would
// edit to fix it. Every bed that foreground actually fails on stays attached as
// a named observation, so nothing is hidden and the UI can list both — one
// problem, two surfaces, one edit.
//
// Nothing is discarded. `issues` is a read model over the raw diagnostics; the
// diagnostics themselves are untouched and every stable code stays available to
// tests and support.

import { PRESENTATION_DIAGNOSTIC_CODES } from "./shapeContractErrors.mjs";
import { utf8Compare } from "./schemaUtilities.mjs";

// What KIND of problem this is, in the owner's terms rather than the code's.
// The three families are the only ones the Studio is permitted to block on.
export const DESIGN_ISSUE_CLASSES = Object.freeze({
  // Text or an informational glyph cannot be read on the surface it overlays.
  READABILITY: "readability",
  // A highlight, selection, focus ring, unread mark, active or disabled state
  // no longer differs enough from its real surroundings to do its job.
  DISTINCTION: "distinction",
  // Malformed data, an undeclared coordinate, a stale binding, missing
  // authority — anything structural rather than visual.
  CONTRACT: "contract",
});

const CONTRAST_CODES = new Set([
  PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE,
  PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_INDETERMINATE,
]);

function classifyDiagnostic(diagnostic) {
  if (!CONTRAST_CODES.has(diagnostic.code)) return DESIGN_ISSUE_CLASSES.CONTRACT;
  return diagnostic.detail?.relationshipKey === "signal.distinct"
    ? DESIGN_ISSUE_CLASSES.DISTINCTION
    : DESIGN_ISSUE_CLASSES.READABILITY;
}

export function designIssueId(surfaceKey, propertyKey) {
  return `${surfaceKey || "?"}::${propertyKey || "?"}`;
}

function observationOf(diagnostic) {
  const detail = diagnostic.detail;
  return Object.freeze({
    code: diagnostic.code,
    background: detail?.background || null,
    backgroundKind: detail?.backgroundKind || "unknown",
    classKey: detail?.classKey || null,
    measuredRatio: detail?.measuredRatio ?? null,
    requiredRatio: detail?.requiredRatio ?? null,
    measuredIsLowerBound: detail?.measuredIsLowerBound === true,
    reasonKey: detail?.reasonKey || null,
  });
}

// Two observations describing the same foreground on the same bed in the same
// class are the same observation. This can happen when a recipe declares a
// property-level `contrastAgainst` and a class pair that resolve to one
// relationship; counting it twice would be the exact duplicate the owner sees.
function observationKey(observation) {
  const background = observation.background;
  return [
    observation.code,
    background ? `${background.surfaceKey}:${background.propertyKey}` : "?",
    observation.classKey || "*",
  ].join("|");
}

/**
 * Groups raw resolver diagnostics into owner-facing issues.
 *
 * @param {object[]} diagnostics resolved diagnostics, in any order
 * @param {object}   options `{ surfaceOrder }` — the recipe's own reading order,
 *                  used only for deterministic presentation ordering
 * @returns {{ issues: object[], counts: object }}
 */
export function buildDesignIssues(diagnostics = [], { surfaceOrder = [] } = {}) {
  const byCoordinate = new Map();
  for (const diagnostic of diagnostics) {
    if (!diagnostic || diagnostic.severity !== "error") continue;
    const issueId = designIssueId(diagnostic.surfaceKey, diagnostic.propertyKey);
    if (!byCoordinate.has(issueId)) {
      byCoordinate.set(issueId, {
        issueId,
        surfaceKey: diagnostic.surfaceKey || null,
        propertyKey: diagnostic.propertyKey || null,
        classKey: classifyDiagnostic(diagnostic),
        relationshipKey: diagnostic.detail?.relationshipKey || null,
        codes: new Set(),
        seen: new Set(),
        observations: [],
      });
    }
    const issue = byCoordinate.get(issueId);
    issue.codes.add(diagnostic.code);
    // A structural problem outranks a visual one on the same coordinate: it has
    // to be resolved before the visual verdict even means anything.
    if (classifyDiagnostic(diagnostic) === DESIGN_ISSUE_CLASSES.CONTRACT) {
      issue.classKey = DESIGN_ISSUE_CLASSES.CONTRACT;
    }
    if (!CONTRAST_CODES.has(diagnostic.code)) continue;
    const observation = observationOf(diagnostic);
    const key = observationKey(observation);
    if (issue.seen.has(key)) continue;
    issue.seen.add(key);
    issue.observations.push(observation);
  }

  const surfaceRank = new Map(surfaceOrder.map((key, index) => [key, index]));
  const rankOf = (surfaceKey) =>
    (surfaceRank.has(surfaceKey) ? surfaceRank.get(surfaceKey) : surfaceOrder.length);

  const issues = [...byCoordinate.values()].map((issue) => {
    // The observations are ordered the same way every run: by class (the
    // unqualified property-level relationship first), then by bed.
    const observations = [...issue.observations].sort((left, right) =>
      utf8Compare(left.classKey || "", right.classKey || "")
      || utf8Compare(observationKey(left), observationKey(right)));
    const failures = observations.filter((entry) =>
      entry.code === PRESENTATION_DIAGNOSTIC_CODES.CONTRAST_FAILURE);
    // The number the owner is shown is the WORST case across every bed this
    // value actually lands on, and the STRICTEST floor any of them demands.
    // Reporting the friendlier of two real relationships would be a lie that
    // makes the repair suggestion wrong.
    const measuredRatio = failures.length === 0
      ? null
      : failures.reduce(
        (worst, entry) =>
          (entry.measuredRatio !== null && (worst === null || entry.measuredRatio < worst)
            ? entry.measuredRatio
            : worst),
        null,
      );
    const requiredRatio = observations.reduce(
      (strictest, entry) =>
        (entry.requiredRatio !== null && (strictest === null || entry.requiredRatio > strictest)
          ? entry.requiredRatio
          : strictest),
      null,
    );
    const indeterminate = observations.length > 0 && failures.length === 0;
    return Object.freeze({
      issueId: issue.issueId,
      surfaceKey: issue.surfaceKey,
      propertyKey: issue.propertyKey,
      classKey: issue.classKey,
      relationshipKey: issue.relationshipKey,
      codes: Object.freeze([...issue.codes].sort(utf8Compare)),
      indeterminate,
      measuredRatio,
      requiredRatio,
      measuredIsLowerBound: failures.some((entry) => entry.measuredIsLowerBound),
      reasonKey: observations.find((entry) => entry.reasonKey)?.reasonKey || null,
      observations: Object.freeze(observations),
    });
  }).sort((left, right) =>
    rankOf(left.surfaceKey) - rankOf(right.surfaceKey)
    || utf8Compare(left.issueId, right.issueId));

  const counts = { total: 0, indeterminate: 0, perSurface: {} };
  for (const issue of issues) {
    if (issue.indeterminate) {
      counts.indeterminate += 1;
      continue;
    }
    counts.total += 1;
    counts.perSurface[issue.surfaceKey] = (counts.perSurface[issue.surfaceKey] || 0) + 1;
  }
  for (const key of Object.keys(DESIGN_ISSUE_CLASSES)) {
    const classKey = DESIGN_ISSUE_CLASSES[key];
    counts[classKey] = issues.filter((issue) =>
      issue.classKey === classKey && !issue.indeterminate).length;
  }
  return { issues: Object.freeze(issues), counts: Object.freeze(counts) };
}

/**
 * The next issue after `issueId`, cycling deterministically and never getting
 * stuck: an unknown or absent current issue starts at the first one.
 */
export function nextDesignIssue(issues, issueId) {
  if (!Array.isArray(issues) || issues.length === 0) return null;
  const index = issues.findIndex((issue) => issue.issueId === issueId);
  return issues[(index + 1) % issues.length];
}

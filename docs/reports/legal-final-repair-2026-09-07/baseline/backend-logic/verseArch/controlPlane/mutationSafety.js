// SELF-VERSE REBUILD — Phase 8 Control-Plane Module
// Owner: self-verse-only (control-plane authoring engine)
// Policy: Classifies a candidate owner-config patch (builder_config delta +
//   governance delta) into per-field safety entries and a composite impact
//   summary. Reads ground truth from `controlTaxonomy.js`; never decides
//   safety on its own. Used by:
//     - getVerseControlOverview to declare per-control safety chips
//     - updateVerseAdminConfig (dry-run mode) to return preview impact
//     - updateVerseAdminConfig (apply mode) to surface the consequences
//       the owner just triggered
// See: docs/self-verse-rebuild/phase-8/PHASE_8_LOGIC_HANDOFF_FOR_CODEX.md

import {
  SAFETY_CLASSES,
  CONTROL_REGISTRY,
  getControlByBuilderPath,
  getControlByGovernancePath,
  getControlByBehaviorPath,
} from "./controlTaxonomy.js";

// Severity ordering — used to compute the composite class for a patch.
// Higher value = stricter UX gate.
const SEVERITY_ORDER = Object.freeze({
  [SAFETY_CLASSES.HOT]:             0,
  [SAFETY_CLASSES.GUARDED]:         1,
  [SAFETY_CLASSES.RORA_RESERVED]:   2,
  [SAFETY_CLASSES.STAGED]:          3,
  [SAFETY_CLASSES.MIGRATION_BOUND]: 4,
  // PHASE-10B Task 6: LOCKED_DISPLAY ranks just below LOCKED. It is
  // refused at the mutation edge identically to LOCKED, but the
  // overview surface labels it as "wiring pending" so the UI can
  // explain why the card is read-only.
  [SAFETY_CLASSES.LOCKED_DISPLAY]:  5,
  [SAFETY_CLASSES.LOCKED]:          6,
});

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function getDottedValue(obj, path) {
  if (!obj || typeof path !== "string") return undefined;
  const parts = path.split(".").filter(Boolean);
  let cur = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[part];
  }
  return cur;
}

function shallowEqualScalar(a, b) {
  if (a === b) return true;
  if (a == null && b == null) return true;
  if (typeof a !== typeof b) return false;
  return false;
}

// Resolve the effective safety class given the registry entry, the new
// value, and whether this is a disable transition for a capability.
function resolveEffectiveClass(entry, before, after) {
  if (!entry) return SAFETY_CLASSES.LOCKED;

  let cls = entry.safetyClass;

  // Capability disable elevation: enable=STAGED, disable=MIGRATION_BOUND.
  if (entry.disableClass && before === true && after === false) {
    cls = entry.disableClass;
  }

  // Privacy widening: invite_only/unlisted -> public is STAGED, others GUARDED.
  if (entry.elevatedClass && entry.elevatedClass[String(after)]) {
    cls = entry.elevatedClass[String(after)];
  }

  return cls;
}

function classifyBuilderConfigPatch(currentBuilderConfig, patch) {
  const entries = [];
  if (!isPlainObject(patch)) return entries;

  // Walk every registered builder_config control. We do not blindly walk
  // the patch object; that would let a stray key slip through. Only
  // registered controls are classified.
  for (const ctrl of CONTROL_REGISTRY) {
    if (ctrl.pathRoot !== "builder_config") continue;
    const before = getDottedValue(currentBuilderConfig, ctrl.path);
    const after  = getDottedValue(patch, ctrl.path);

    // The patch only carries fields the owner is sending. If the path is
    // absent in the patch, this control is not being changed.
    if (after === undefined && !pathPresentInPatch(patch, ctrl.path)) continue;

    if (shallowEqualScalar(before, after)) {
      entries.push({
        controlId:   ctrl.id,
        fieldPath:   ctrl.path,
        before,
        after,
        safetyClass: ctrl.safetyClass,
        changed:     false,
        requires:    requirementsFor(ctrl, ctrl.safetyClass, ctrl.irreversible === true),
      });
      continue;
    }

    const effectiveClass = resolveEffectiveClass(ctrl, before, after);
    entries.push({
      controlId:   ctrl.id,
      fieldPath:   ctrl.path,
      before,
      after,
      safetyClass: effectiveClass,
      changed:     true,
      requires:    requirementsFor(ctrl, effectiveClass, ctrl.irreversible === true),
    });
  }

  return entries;
}

// True if the patch object has the dotted path at all (even if undefined).
// This lets us distinguish "owner did not touch this field" from "owner
// explicitly cleared it." Today the owner panel sends positive values, so
// this primarily matters for nested objects like `features` and `showcase`.
function pathPresentInPatch(obj, path) {
  if (!isPlainObject(obj)) return false;
  const parts = path.split(".").filter(Boolean);
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) {
    cur = cur?.[parts[i]];
    if (!isPlainObject(cur)) return false;
  }
  return Object.prototype.hasOwnProperty.call(cur, parts[parts.length - 1]);
}

// PHASE 10B-A2 Task 4 — classify a manifest.behaviors patch. The patch
// shape is `{ [behaviorId]: { policy: {...} } }`. Each entry is matched
// against the BEHAVIOR_PATH-keyed registry; entries that target a
// behavior id with no owner-facing control are blocked at the API edge.
function classifyBehaviorsPatch(currentBehaviorOverrides, patch) {
  const entries = [];
  if (!isPlainObject(patch)) return entries;

  for (const behaviorId of Object.keys(patch)) {
    const ctrl = getControlByBehaviorPath(behaviorId);
    const after = patch[behaviorId];
    const before = currentBehaviorOverrides ? currentBehaviorOverrides[behaviorId] : undefined;

    if (!ctrl) {
      // Unknown / unregistered behavior id — refuse outright.
      entries.push({
        controlId:   `behaviors.${behaviorId}`,
        fieldPath:   behaviorId,
        before,
        after,
        safetyClass: SAFETY_CLASSES.LOCKED,
        changed:     true,
        requires:    requirementsFor(null, SAFETY_CLASSES.LOCKED, false),
      });
      continue;
    }

    const changed = JSON.stringify(before) !== JSON.stringify(after);
    const cls = ctrl.safetyClass;
    entries.push({
      controlId:   ctrl.id,
      fieldPath:   ctrl.path,
      before,
      after,
      safetyClass: cls,
      changed,
      requires:    requirementsFor(ctrl, cls, ctrl.irreversible === true),
    });
  }

  return entries;
}

function classifyGovernancePatch(currentGovernance, patch) {
  const entries = [];
  if (!isPlainObject(patch)) return entries;

  for (const ctrl of CONTROL_REGISTRY) {
    if (ctrl.pathRoot !== "governance") continue;
    const before = getDottedValue(currentGovernance, ctrl.path);
    const after  = getDottedValue(patch, ctrl.path);

    if (after === undefined && !pathPresentInPatch(patch, ctrl.path)) continue;

    const changed = !shallowEqualScalar(before, after);
    const cls = resolveEffectiveClass(ctrl, before, after);
    entries.push({
      controlId:   ctrl.id,
      fieldPath:   ctrl.path,
      before,
      after,
      safetyClass: cls,
      changed,
      requires:    requirementsFor(ctrl, cls, ctrl.irreversible === true),
    });
  }

  return entries;
}

function requirementsFor(ctrl, cls, irreversible) {
  const r = {
    confirm:        false,
    recompile:      false,
    memberWarn:     false,
    slugRetype:     false,
    staged:         false,
    requestOnly:    false,
    blocked:        false,
    reason:         null,
  };
  switch (cls) {
    case SAFETY_CLASSES.HOT:
      r.recompile = true; // engine still recompiles, but UX is one-click.
      break;
    case SAFETY_CLASSES.GUARDED:
      r.confirm    = true;
      r.recompile  = true;
      r.memberWarn = true;
      break;
    case SAFETY_CLASSES.STAGED:
      r.confirm    = true;
      r.recompile  = true;
      r.memberWarn = true;
      r.staged     = true;
      break;
    case SAFETY_CLASSES.MIGRATION_BOUND:
      r.confirm    = true;
      r.recompile  = true;
      r.memberWarn = true;
      if (irreversible) r.slugRetype = true;
      break;
    case SAFETY_CLASSES.LOCKED:
      r.blocked = true;
      r.reason  = "Locked: not owner-mutable.";
      break;
    case SAFETY_CLASSES.LOCKED_DISPLAY:
      // PHASE-10B Task 6: behave like LOCKED at the mutation edge so a
      // patch is refused, but expose a different reason so the control
      // room can label the card as "wiring pending" instead of
      // "permanently locked".
      r.blocked = true;
      r.reason  = "Display-only: owner mutation handler not yet wired.";
      break;
    case SAFETY_CLASSES.RORA_RESERVED:
      r.requestOnly = true;
      r.reason      = "Owner expresses intent; Rora applies.";
      break;
    default:
      r.blocked = true;
      r.reason  = "Unknown safety class.";
  }
  return r;
}

// Composite impact summary across a full patch.
export function summarizeImpact(entries) {
  const changed = entries.filter((e) => e.changed);
  if (changed.length === 0) {
    return {
      noOp:                true,
      compositeClass:      SAFETY_CLASSES.HOT,
      requiresConfirm:     false,
      requiresRecompile:   false,
      requiresMemberWarn:  false,
      requiresStaged:      false,
      hasRequestOnly:      false,
      hasBlocked:          false,
      changedFields:       [],
    };
  }

  let highest = SAFETY_CLASSES.HOT;
  let highestRank = -1;
  for (const e of changed) {
    const rank = SEVERITY_ORDER[e.safetyClass] ?? 0;
    if (rank > highestRank) {
      highest = e.safetyClass;
      highestRank = rank;
    }
  }

  return {
    noOp:                false,
    compositeClass:      highest,
    requiresConfirm:     changed.some((e) => e.requires.confirm),
    requiresRecompile:   changed.some((e) => e.requires.recompile),
    requiresMemberWarn:  changed.some((e) => e.requires.memberWarn),
    requiresStaged:      changed.some((e) => e.requires.staged),
    hasRequestOnly:      changed.some((e) => e.requires.requestOnly),
    hasBlocked:          changed.some((e) => e.requires.blocked),
    changedFields:       changed.map((e) => ({
      controlId:   e.controlId,
      fieldPath:   e.fieldPath,
      safetyClass: e.safetyClass,
      before:      e.before,
      after:       e.after,
    })),
  };
}

// Classify a full owner config patch.
//   currentVerse        : the verse row as fetched from verseModel
//   builderConfigPatch  : req.body.builder_config
//   governancePatch     : req.body.governance (already passed through
//                         normalizeIncomingGovernancePatch)
//   behaviorsPatch      : req.body.behaviors (PHASE 10B-A2 Task 4 — an
//                         object keyed by behavior id whose values are
//                         policy patches that override archetype defaults)
// Returns { entries, summary }.
export function classifyAdminConfigPatch({ currentVerse, builderConfigPatch, governancePatch, behaviorsPatch }) {
  const currentBuilderConfig = currentVerse?.builder_config || {};
  const currentGovernance    = currentVerse?.governance     || {};
  const currentBehaviorOverrides = currentBuilderConfig.behaviorOverrides || {};

  const builderEntries  = classifyBuilderConfigPatch(currentBuilderConfig, builderConfigPatch || {});
  const govEntries      = classifyGovernancePatch(currentGovernance, governancePatch || {});
  const behaviorEntries = classifyBehaviorsPatch(currentBehaviorOverrides, behaviorsPatch || {});
  const entries         = [...builderEntries, ...govEntries, ...behaviorEntries];
  const summary         = summarizeImpact(entries);
  return { entries, summary };
}

// Returns true if the patch should be blocked outright at the API edge.
// Today this is when any field in the patch is LOCKED. RORA_RESERVED is
// not blocked at the edge — the owner expresses intent and Rora reads it
// downstream.
export function shouldBlockPatch(summary) {
  return summary.hasBlocked === true;
}

// Variant Layer — Design Studio DS-R3 — provenance and scope copy.
//
// Pure helpers that turn resolver truth into the words a person reads. They are
// generic: every recipe-specific noun ("channel cards", "Studio", "lounge")
// arrives as a contract label or an authority-supplied target label, never as a
// literal in this file.

export const SOURCE_KINDS = Object.freeze({
  BASE: "base",
  PRESET: "preset",
  EDITED: "edited",
  INHERITED: "inherited",
});

function scopeLabel({ scopeKind, sectionLabel, groupKindLabel, groupLabel, entityKindLabel }) {
  if (scopeKind === "verse") return "VERSE";
  if (scopeKind === "surface") return `ALL ${sectionLabel.toUpperCase()}`;
  if (scopeKind === "group") {
    return `${groupKindLabel.toUpperCase()} · ${String(groupLabel || "").toUpperCase()}`;
  }
  if (scopeKind === "entity") return `THIS ${entityKindLabel.toUpperCase()}`;
  return "RECIPE BASE";
}

// Answers the five questions a property row must answer, from resolver output
// plus the draft's own lineage — never from a copied fallback value.
//
// The tag always names where the value the user can SEE came from. That matters
// because a value set at a broad layer can be shadowed by a narrower one: in
// that case the row still offers Reset for the local operation at the editing
// scope, but it does not claim the visible value is the edited one.
export function describeSource({
  resolved,
  effectiveOrigin,
  effectiveIsEditingScope,
  presetLabel,
  sectionLabel,
  targetLabels,
}) {
  if (!resolved) return { kind: SOURCE_KINDS.BASE, text: "RECIPE BASE" };
  if (resolved.source === "recipe") return { kind: SOURCE_KINDS.BASE, text: "RECIPE BASE" };
  const scope = resolved.scope || {};
  if (resolved.source === "draft") {
    if (effectiveOrigin === "preset" && presetLabel) {
      return { kind: SOURCE_KINDS.PRESET, text: `PRESET · ${presetLabel.toUpperCase()}` };
    }
    if (effectiveIsEditingScope) {
      return { kind: SOURCE_KINDS.EDITED, text: "EDITED · PREVIEW" };
    }
  }
  const kind = resolved.source === "draft" ? scope.kind : resolved.source;
  return {
    kind: SOURCE_KINDS.INHERITED,
    text: scopeLabel({
      scopeKind: kind,
      sectionLabel,
      groupKindLabel: targetLabels?.groupKindLabel || scope.groupKind || "group",
      groupLabel: targetLabels?.groupLabel || scope.groupId || "",
      entityKindLabel: targetLabels?.entityKindLabel || scope.entityKind || "entity",
    }),
  };
}

// What Reset will reveal. Announced verbatim to screen readers, so it must be
// the next authoritative layer, not a guess.
export function describeResetOutcome({ nextSource, sectionLabel, presetLabel }) {
  if (!nextSource) return "Reset removes this local change.";
  if (nextSource === "preset" && presetLabel) {
    return `Reset removes this change and reveals the ${presetLabel} preset value.`;
  }
  if (nextSource === "recipe") return "Reset removes this change and reveals the recipe base value.";
  if (nextSource === "verse") return "Reset removes this change and reveals the Verse value.";
  if (nextSource === "surface") {
    return `Reset removes this change and reveals the value set for all ${sectionLabel.toLowerCase()}.`;
  }
  return "Reset removes this change and reveals the next inherited value.";
}

// Target choices are phrased from actual contract semantics: a Verse-layer value
// on a surface-bound property reaches every instance of *that surface*, which is
// not the same sentence as "everything in the Verse".
export function describeTarget({ target, sectionLabel, isGlobalSurface, entityLabel, groupLabel }) {
  if (target.scopeKind === "verse") {
    return {
      label: isGlobalSurface ? "Entire Verse" : `All ${sectionLabel.toLowerCase()} in this Verse`,
      consequence: isGlobalSurface
        ? "Sets the Verse-wide layer — every surface inherits it unless something closer overrides it."
        : `Sets the Verse layer for ${sectionLabel.toLowerCase()}. New ones inherit it.`,
    };
  }
  if (target.scopeKind === "surface") {
    return {
      label: `All ${sectionLabel.toLowerCase()} on this surface`,
      consequence: `Every one of these, everywhere. New ${sectionLabel.toLowerCase()} inherit this.`,
    };
  }
  if (target.scopeKind === "group") {
    return {
      label: `${sectionLabel} in ${groupLabel}`,
      consequence: `Only ${groupLabel}. New members of ${groupLabel} inherit this.`,
    };
  }
  return {
    label: `This ${target.entityKind} · ${entityLabel}`,
    consequence: `${entityLabel} only — nothing else changes.`,
  };
}

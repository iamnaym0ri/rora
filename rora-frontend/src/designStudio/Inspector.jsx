// Variant Layer — Design Studio DS-R3 — inspector, target selector and rows.
//
// Scope sits at the head of the inspector because it changes the meaning of
// every control beneath it. Properties are progressive concern groups rather
// than a flat wall of inputs, and every row answers the five questions: what am
// I editing, where will it apply, where does the value come from, did I change
// it here, and what will Reset reveal.

import { useId } from "react";
import { RegistryControlBoundary } from "./RegistryControlBoundary.jsx";
import { propertyAllowsTarget, widestAllowedScopeId } from "./state/designStudioMaterializer.js";
import { describeResetOutcome, describeSource } from "./state/designStudioProvenance.js";

const GROUP_LABELS = Object.freeze({
  surface: "SURFACE",
  typography: "TYPOGRAPHY",
  signals: "SIGNALS",
  rhythm: "RHYTHM",
  edges: "EDGES & DEPTH",
});

function ValidationLine({ diagnostics, id }) {
  if (!diagnostics || diagnostics.length === 0) return null;
  const failure = diagnostics.find((entry) => entry.code === "contrast_failure");
  const indeterminate = diagnostics.find((entry) => entry.code === "contrast_indeterminate");
  if (failure) {
    return (
      <div className="st-vmsg bad" id={id} role="status">
        <i aria-hidden="true">✕</i>
        <span>
          Minimum guaranteed contrast across the complete paint is below the required floor.
          Adjust the paint or the text colour — this can never apply as-is.
        </span>
      </div>
    );
  }
  if (indeterminate) {
    return (
      <div className="st-vmsg ind" id={id} role="status">
        <i aria-hidden="true">◐</i>
        <span>
          Contrast cannot be verified for this composition. The preview keeps rendering and a
          future Apply stays blocked until it is resolvable.
        </span>
      </div>
    );
  }
  return null;
}

function ContrastPass({ property, resolved, id }) {
  if (!property.accessibility?.contrastAgainst) return null;
  if (!resolved || resolved.diagnostics.length > 0) return null;
  return (
    <div className="st-vmsg ok" id={id} role="status">
      <i aria-hidden="true">✓</i>
      <span>
        Minimum guaranteed contrast across the complete paint meets the
        {" "}{property.accessibility.minimumContrastRatio}:1 floor.
      </span>
    </div>
  );
}

export function PropertyRow({
  property,
  copy,
  controlRegistry,
  resolved,
  localOperation,
  effectiveOrigin,
  effectiveIsEditingScope,
  presetLabel,
  sectionLabel,
  targetLabels,
  allowed,
  refusalText,
  onSet,
  onReset,
}) {
  const rowId = useId();
  const label = copy.label(property.labelKey);
  const help = copy.optional(`help.${property.labelKey}`);
  const source = describeSource({
    resolved,
    effectiveOrigin,
    effectiveIsEditingScope,
    presetLabel,
    sectionLabel,
    targetLabels,
  });
  const canReset = !!localOperation && property.resetCapability;
  const resetHint = describeResetOutcome({
    nextSource: effectiveOrigin === "local" && presetLabel ? "preset" : resolved?.source,
    sectionLabel,
    presetLabel,
  });
  const describedBy = `${rowId}-desc`;
  return (
    <div
      className={`st-prop${allowed ? "" : " dis"}`}
      data-property={property.propertyKey}
      data-surface={property.surfaceKey}
      data-source={source.kind}
    >
      <div className="st-plr">
        <span className="lb" title={label}>{label}</span>
        <span className={`st-src ${source.kind}`}>{source.text}</span>
        <button
          type="button"
          className="st-reset"
          disabled={!canReset || !allowed}
          onClick={onReset}
          aria-label={`Reset ${label}. ${resetHint}`}
        >
          ↺ RESET
        </button>
      </div>
      <RegistryControlBoundary
        property={property}
        controlRegistry={controlRegistry}
        value={resolved?.value}
        copy={copy}
        onChange={onSet}
        disabled={!allowed}
        describedBy={describedBy}
      />
      <span id={describedBy} hidden>
        {`${label}. Value from ${source.text.toLowerCase()}.`}
        {canReset ? ` ${resetHint}` : ""}
      </span>
      {help && <div className="st-phelp">{help}</div>}
      <ValidationLine diagnostics={resolved?.diagnostics} id={`${rowId}-check`} />
      <ContrastPass property={property} resolved={resolved} id={`${rowId}-ok`} />
      {!allowed && refusalText && (
        <div className="st-phelp refused" role="status">{refusalText}</div>
      )}
    </div>
  );
}

export function TargetScopeControl({ targets, selectedId, onChange, describedText, disabled }) {
  const id = useId();
  return (
    <>
      <span className="st-scope">
        <label className="k" htmlFor={id}>APPLY PREVIEW TO</label>
        <select
          id={id}
          value={selectedId}
          disabled={disabled || targets.length < 2}
          onChange={(event) => onChange(event.target.value)}
        >
          {targets.map((target) => (
            <option key={target.id} value={target.id}>{target.label}</option>
          ))}
        </select>
      </span>
      <span className="st-scopenote">{describedText}</span>
    </>
  );
}

export function Inspector({
  section,
  sectionLabel,
  copy,
  controlRegistry,
  targets,
  selectedTargetId,
  onTargetChange,
  targetConsequence,
  resolvedProperties,
  operationFor,
  effectiveOriginFor,
  effectiveIsEditingScopeFor,
  presetLabel,
  targetLabels,
  onSet,
  onReset,
  onResetSection,
  hasLocalChanges,
  selectedTarget,
  // Contract-driven responsive applicability. `null` means the contract
  // declares no responsive constraint, which is the pre-1.3.0 behaviour.
  frameApplies = null,
  frameLabel = null,
}) {
  return (
    <section className="st-insp" aria-label={`${sectionLabel} properties`}>
      <div className="st-ihead">
        <h2>{sectionLabel}</h2>
        {section.recipeOwnedProfile && (
          <span className="sub">
            RECIPE-OWNED PREVIEW · ONLY THESE {section.propertyCount} VALUES ARE EDITABLE
          </span>
        )}
        <TargetScopeControl
          targets={targets}
          selectedId={selectedTargetId}
          onChange={onTargetChange}
          describedText={targetConsequence}
        />
        <button
          type="button"
          className="st-reset section"
          onClick={onResetSection}
          disabled={!hasLocalChanges}
        >
          ↺ RESET SECTION
        </button>
      </div>
      {/* The property list scrolls. When every property in a section is refused
          — which a responsive-applicability contract makes routine — the region
          has no focusable content of its own, so a keyboard user could not
          scroll it to read the refusals. It owns a tab stop and a name. */}
      <div className="st-ibody" tabIndex={0} role="group" aria-label={`${sectionLabel} property list`}>
        {section.groups.map(({ group, properties }) => (
          <div className="st-grp" key={group}>
            <h3 className="st-grph">
              {GROUP_LABELS[group]}<span className="n">{properties.length}</span>
            </h3>
            {properties.map((property) => {
              const scopeAllowed = propertyAllowsTarget(property, selectedTarget);
              // A value the contract says does not apply to the frame on screen
              // is refused with the SAME reviewed pattern as an out-of-scope
              // value: visible, explained, and impossible to edit blind. It is
              // never merely hidden in CSS while the contract claims otherwise.
              const inFrame = frameApplies ? frameApplies(property) : true;
              const allowed = scopeAllowed && inFrame;
              const widest = widestAllowedScopeId(property);
              const refusalText = allowed
                ? null
                : !scopeAllowed
                  ? (
                    `Not available for “${targets.find((entry) => entry.id === selectedTargetId)?.label}” — `
                    + `this property applies at the ${widest} layer. Switch the target above to edit it.`
                  )
                  : (
                    `Not part of the ${frameLabel || "current"} layout — this recipe uses a different `
                    + "treatment there. Switch the preview frame above to edit it."
                  );
              return (
                <PropertyRow
                  key={property.propertyKey}
                  property={property}
                  copy={copy}
                  controlRegistry={controlRegistry}
                  resolved={resolvedProperties[property.propertyKey]}
                  localOperation={operationFor(property)}
                  effectiveOrigin={effectiveOriginFor(property)}
                  effectiveIsEditingScope={effectiveIsEditingScopeFor(property)}
                  presetLabel={presetLabel}
                  sectionLabel={sectionLabel}
                  targetLabels={targetLabels}
                  allowed={allowed}
                  refusalText={refusalText}
                  onSet={(value, options) => onSet(property, value, options)}
                  onReset={() => onReset(property)}
                />
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}

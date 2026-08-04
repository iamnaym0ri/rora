// Variant Layer — Design Studio — inspector column.
//
// A full-height right column, never a bottom sliver. Each property is a card
// that answers the five questions the old flat row list only implied: what am I
// editing, where will it apply, where does the visible value come from, did I
// change it here, and what will Reset reveal.
//
// The target row is honest rather than invented. A contract that declares only
// Verse scope gets one stated row saying so; a contract that really does offer
// narrower targets gets a real selector. Nothing here manufactures a choice the
// contract does not declare.

import { useId, useMemo } from "react";

import { RegistryControlBoundary } from "./RegistryControlBoundary.jsx";
import { propertyAllowsTarget, widestAllowedScopeId } from "./state/designStudioMaterializer.js";
import { describeResetOutcome, describeSource, SOURCE_KINDS } from "./state/designStudioProvenance.js";
import { TARGET_AUTHORITY_STATUS } from "./runtime/targetAuthorityDemand.mjs";

const GROUP_LABELS = Object.freeze({
  surface: "Surface",
  typography: "Typography",
  signals: "Signals",
  rhythm: "Rhythm",
  edges: "Edges & depth",
});

const SOURCE_BADGES = Object.freeze({
  [SOURCE_KINDS.BASE]: { label: "Base", tone: "base" },
  [SOURCE_KINDS.PRESET]: { label: "Preset", tone: "preset" },
  [SOURCE_KINDS.EDITED]: { label: "Custom", tone: "custom" },
  [SOURCE_KINDS.INHERITED]: { label: "Inherited", tone: "inherited" },
});

// ── Validation ──────────────────────────────────────────────────────────────
// Every message carries a glyph, a border AND prose. Nothing is signalled by
// hue alone, and each message is programmatically associated with its control.

function ValidationMessage({ diagnostics, id }) {
  if (!diagnostics || diagnostics.length === 0) return null;
  const failure = diagnostics.find((entry) => entry.code === "contrast_failure");
  const indeterminate = diagnostics.find((entry) => entry.code === "contrast_indeterminate");
  if (failure) {
    return (
      <div className="dsx-msg bad" id={id} role="alert">
        <span className="g" aria-hidden="true">!</span>
        <span>
          The minimum guaranteed contrast across the complete paint is below the
          contract floor. This can never apply as-is — adjust the paint or the
          text colour.
        </span>
      </div>
    );
  }
  if (indeterminate) {
    return (
      <div className="dsx-msg ind" id={id} role="alert">
        <span className="g" aria-hidden="true">◐</span>
        <span>
          This value is not provably opaque, so its contrast cannot be certified.
          The preview keeps rendering and review stays blocked until it resolves.
        </span>
      </div>
    );
  }
  return null;
}

function ContrastPass({ property, resolved }) {
  if (!property.accessibility?.contrastAgainst) return null;
  if (!resolved || resolved.diagnostics.length > 0) return null;
  return (
    <div className="dsx-msg ok">
      <span className="g" aria-hidden="true">✓</span>
      <span>
        Minimum guaranteed contrast across the complete paint meets the
        {" "}{property.accessibility.minimumContrastRatio}:1 floor.
      </span>
    </div>
  );
}

// ── Target authority (L-003) ────────────────────────────────────────────────

export function TargetAuthorityRow({
  targets,
  selectedTargetId,
  onTargetChange,
  targetConsequence,
  authorityState,
  requiresTargetAuthority,
  onRetry,
}) {
  const selectId = useId();
  const status = requiresTargetAuthority
    ? authorityState?.status || TARGET_AUTHORITY_STATUS.IDLE
    : TARGET_AUTHORITY_STATUS.READY;

  if (status === TARGET_AUTHORITY_STATUS.UNAVAILABLE) {
    return (
      <div className="dsx-target bad" role="status" data-target-authority-status={status}>
        <span className="lb">Applies to</span>
        <span className="sel bad">Target authority unavailable</span>
        <p>
          {authorityState?.message
            || "The server could not confirm which targets this surface declares."}
          {" "}<b>Your local draft is preserved</b> and no target operation was sent.
        </p>
        <button type="button" className="dsx-retry" onClick={onRetry}>
          ↻ Retry target load
        </button>
      </div>
    );
  }

  if (status === TARGET_AUTHORITY_STATUS.LOADING) {
    return (
      <div className="dsx-target busy" data-target-authority-status={status}>
        <span className="lb">Applies to</span>
        <span className="sel">
          <span className="fill">Loading targets…</span>
          <span className="dsx-meta">LOADING</span>
        </span>
        <p>{authorityState?.message || "Asking the server which targets this surface declares."}</p>
      </div>
    );
  }

  // More than one declared target is a real choice and gets a real control.
  if (targets.length > 1) {
    return (
      <div className="dsx-target" data-target-authority-status={status}>
        <label className="lb" htmlFor={selectId}>Applies to</label>
        <select
          id={selectId}
          className="dsx-targetsel"
          value={selectedTargetId}
          onChange={(event) => onTargetChange(event.target.value)}
        >
          {targets.map((target) => (
            <option key={target.id} value={target.id}>{target.label}</option>
          ))}
        </select>
        <p>{targetConsequence}</p>
      </div>
    );
  }

  const only = targets[0];
  if (!only) {
    return (
      <div className="dsx-target bad" role="status" data-target-authority-blocked>
        <span className="lb">Applies to</span>
        <span className="sel bad">No authorized target</span>
        <p>
          No authorized editing target is available for this surface, so no target
          edit can be made. Your local draft is preserved.
        </p>
      </div>
    );
  }

  const emptyNote = status === TARGET_AUTHORITY_STATUS.EMPTY
    ? (authorityState?.message || "The server returned no narrower targets.")
    : null;

  return (
    <div className="dsx-target" data-target-authority-status={status}>
      <span className="lb">Applies to</span>
      <span className="sel" aria-disabled="true">
        <span className="fill">{only.label}</span>
        <span className="dsx-meta">1 OF 1</span>
      </span>
      <p>
        {only.consequence}
        {emptyNote ? ` ${emptyNote}` : " This contract declares no narrower target."}
      </p>
    </div>
  );
}

// ── Zero-property surfaces ──────────────────────────────────────────────────

export function ZeroPropertyPanel({ section, sectionLabel }) {
  const recipeOwned = section.recipeOwnedProfile;
  return (
    <div className="dsx-notice">
      <span className="g" aria-hidden="true">◫</span>
      <h3>
        {recipeOwned
          ? "This surface is recipe-owned"
          : "This surface is contract-fixed"}
      </h3>
      <p>
        The reviewed contract declares <b>zero mutable coordinates</b> on
        {" "}{sectionLabel.toLowerCase()}. That is contract truth — not a broken
        control, and not an unavailable surface. Nothing is missing.
      </p>
      <ul>
        <li>It still previews, in every frame and state it declares.</li>
        <li>It reads against the values you set on neighbouring surfaces.</li>
        <li>Compare works here, so you can check your changes stay legible.</li>
      </ul>
    </div>
  );
}

// ── Property card ───────────────────────────────────────────────────────────

export function PropertyCard({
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
  const cardId = useId();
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
  const badge = SOURCE_BADGES[source.kind] || SOURCE_BADGES[SOURCE_KINDS.INHERITED];
  const canReset = !!localOperation && property.resetCapability;
  const resetHint = describeResetOutcome({
    nextSource: effectiveOrigin === "local" && presetLabel ? "preset" : resolved?.source,
    sectionLabel,
    presetLabel,
  });
  const diagnostics = resolved?.diagnostics || [];
  const failing = diagnostics.some((entry) => entry.code === "contrast_failure");
  const indeterminate = diagnostics.some((entry) => entry.code === "contrast_indeterminate");
  const messageId = `${cardId}-msg`;
  const describedBy = `${cardId}-desc`;
  const tone = [
    source.kind === SOURCE_KINDS.EDITED ? "touched" : "",
    failing ? "bad" : "",
    indeterminate && !failing ? "ind" : "",
    allowed ? "" : "off",
  ].filter(Boolean).join(" ");

  return (
    <section
      className={`dsx-prop${tone ? ` ${tone}` : ""}`}
      data-property={property.propertyKey}
      data-surface={property.surfaceKey}
      data-source={source.kind}
      aria-labelledby={`${cardId}-label`}
    >
      <header className="dsx-prophead">
        <span className="nm" id={`${cardId}-label`} title={label}>{label}</span>
        {/* The chip is short; the full provenance sentence — which layer, and
            which preset by name — stays available as its title and in the
            card's own hidden description. */}
        <span className={`dsx-src ${badge.tone}`} title={source.text}>{badge.label}</span>
        {canReset && allowed && (
          <button
            type="button"
            className="dsx-propreset"
            onClick={onReset}
            aria-label={`Reset ${label}. ${resetHint}`}
            title={resetHint}
          >
            ↺
          </button>
        )}
      </header>
      <div className="dsx-propbody">
        {!allowed && refusalText && (
          <div className="dsx-msg info" role="status">
            <span className="g" aria-hidden="true">◉</span>
            <span>{refusalText}</span>
          </div>
        )}
        <div aria-describedby={diagnostics.length ? messageId : undefined}>
          <RegistryControlBoundary
            property={property}
            controlRegistry={controlRegistry}
            value={resolved?.value}
            copy={copy}
            onChange={onSet}
            disabled={!allowed}
            describedBy={describedBy}
          />
        </div>
        <span id={describedBy} hidden>
          {`${label}. Value from ${source.text.toLowerCase()}.`}
          {canReset ? ` ${resetHint}` : ""}
        </span>
        <ValidationMessage diagnostics={diagnostics} id={messageId} />
        <ContrastPass property={property} resolved={resolved} />
        {help && diagnostics.length === 0 && <div className="dsx-prophelp">{help}</div>}
      </div>
    </section>
  );
}

// ── The column ──────────────────────────────────────────────────────────────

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
  localChangeCount = 0,
  selectedTarget,
  targetAuthorityState = null,
  requiresTargetAuthority = false,
  onRetryTargets = () => {},
  // Contract-driven responsive applicability. `null` means the contract
  // declares no responsive constraint, which is the pre-1.3.0 behaviour.
  frameApplies = null,
  frameLabel = null,
}) {
  const blurb = copy.optional(`blurb.${section.labelKey}`);
  const count = section.propertyCount;
  const groups = useMemo(() => section.groups, [section.groups]);

  return (
    <>
      <div className="dsx-insphead">
        <div className="row">
          <h2>{sectionLabel}</h2>
          <span className="cnt">
            {count === 0 ? "Preview only" : count === 1 ? "1 value" : `${count} values`}
          </span>
        </div>
        {blurb && <p>{blurb}</p>}
        {hasLocalChanges && (
          <button type="button" className="dsx-sectionreset" onClick={onResetSection}>
            ↺ Reset this surface{localChangeCount > 0 ? ` (${localChangeCount})` : ""}
          </button>
        )}
      </div>
      <div className="dsx-inspscroll">
        {count === 0 ? (
          <ZeroPropertyPanel section={section} sectionLabel={sectionLabel} />
        ) : (
          <>
            <TargetAuthorityRow
              targets={targets}
              selectedTargetId={selectedTargetId}
              onTargetChange={onTargetChange}
              targetConsequence={targetConsequence}
              authorityState={targetAuthorityState}
              requiresTargetAuthority={requiresTargetAuthority}
              onRetry={onRetryTargets}
            />
            {!selectedTarget ? null : groups.map(({ group, properties }) => (
              <div className="dsx-propgroup" key={group}>
                {groups.length > 1 && (
                  <h3 className="dsx-grp">
                    {GROUP_LABELS[group] || group}
                    <span className="n">{properties.length}</span>
                  </h3>
                )}
                {properties.map((property) => {
                  const scopeAllowed = propertyAllowsTarget(property, selectedTarget);
                  // A value the contract says does not apply to the frame on
                  // screen is refused with the SAME reviewed pattern as an
                  // out-of-scope value: visible, explained, impossible to edit
                  // blind — never merely hidden while the contract says
                  // otherwise.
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
                        `Not applied in the ${frameLabel || "current"} class. The contract declares `
                        + "this coordinate for another class only, so the specimen withholds it in "
                        + "this frame."
                      );
                  return (
                    <PropertyCard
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
          </>
        )}
      </div>
    </>
  );
}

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

import { useEffect, useId, useMemo, useRef } from "react";

import { RegistryControlBoundary } from "./RegistryControlBoundary.jsx";
import { propertyAllowsTarget, widestAllowedScopeId } from "./state/designStudioMaterializer.js";
import { describeResetOutcome, describeSource, SOURCE_KINDS } from "./state/designStudioProvenance.js";
import { TARGET_AUTHORITY_STATUS } from "./runtime/targetAuthorityDemand.mjs";
import { describeIssue, repairLabel } from "./state/designStudioIssueCopy.js";
import { designIssueId } from "./core/logic/designIssues.mjs";
import { repairSuggestions } from "./core/logic/colorRepair.mjs";
import { StudioIcon, StudioGlyphTile } from "./StudioIcons.jsx";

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
//
// The blocked-value block answers four questions in the order a person asks
// them: what is wrong, which two values conflict, how far off is it, and what
// can I do about it. The exact rule and the stable diagnostic code stay
// reachable underneath, for support and for tests, but never lead.
//
// Every message carries a glyph, a border AND prose. Nothing is signalled by
// hue alone, and each message is programmatically associated with its control.

function ValidationMessage({ issue, describe, repairs, onRepair, onGoToBed, id }) {
  if (!issue || !describe) return null;
  const { tone, headline, sentence, measurement, gradientNote, rule } = describe;
  return (
    <div className={`dsx-issue ${tone}`} id={id} role="alert" data-issue-class={describe.classKey}>
      <p className="hd">
        <StudioIcon name={tone === "ind" ? "info" : "alert"} size={13} />
        <b>{headline}</b>
      </p>
      <p className="sn">{sentence}</p>
      {measurement && (
        <p className="mt">
          <span>{measurement.currentLabel}: <b>{measurement.current}</b></span>
          <span aria-hidden="true">·</span>
          <span>Needed: <b>{measurement.needed}</b></span>
        </p>
      )}
      {gradientNote && <p className="gn">{gradientNote}</p>}
      {(repairs.length > 0 || describe.beds.length > 0) && (
        <div className="dsx-fixes">
          {repairs.map((repair) => (
            <button
              key={repair.actionKey}
              type="button"
              className="dsx-fix"
              onClick={() => onRepair(repair)}
              // The swatch is decorative; the ratio is stated in words so the
              // choice never depends on seeing the colour.
              title={`${repair.value} — ${repair.ratio.toFixed(1)}:1`}
            >
              <i style={{ background: repair.value }} aria-hidden="true" />
              {repairLabel(repair.actionKey)}
            </button>
          ))}
          {/* The other half of every conflict. An owner who wants to keep this
              colour should be able to move the surface instead, in one click. */}
          {describe.beds
            .filter((bed) => bed.sectionId)
            .map((bed) => (
              <button
                key={`${bed.coordinate.surfaceKey}:${bed.coordinate.propertyKey}`}
                type="button"
                className="dsx-fix ghost"
                onClick={() => onGoToBed(bed)}
              >
                Edit “{bed.text}” instead
              </button>
            ))}
        </div>
      )}
      <details className="dsx-tech">
        <summary>Technical details</summary>
        <p>{rule}</p>
        <ul>
          {describe.beds.map((bed) => (
            <li key={`${bed.text}-${bed.classKey || "all"}`}>
              <span className="mono">
                {bed.measuredRatio === null ? "—" : `${bed.measuredRatio.toFixed(2)}:1`}
              </span>
              {" against “"}{bed.text}{"”"}
              {bed.classLabel ? ` · ${bed.classLabel} only` : " · every layout"}
              {bed.backgroundKind === "gradient" ? " · gradient, lowest point" : ""}
            </li>
          ))}
        </ul>
        <p className="mono codes">{issue.codes.join(" · ")}</p>
      </details>
    </div>
  );
}

function ContrastPass({ property, resolved }) {
  if (!property.accessibility?.contrastAgainst) return null;
  if (!resolved || resolved.diagnostics.length > 0) return null;
  return (
    <div className="dsx-msg ok">
      <StudioIcon name="check" size={13} />
      <span>
        Readable against every surface it lands on
        {" "}(needs {property.accessibility.minimumContrastRatio}:1).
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
        {/* The visible word is short because the sentence above it already says
            what failed; the accessible name stays specific, because a screen
            reader user tabbing to it has no such context. */}
        <button
          type="button"
          className="dsx-retry"
          onClick={onRetry}
          aria-label="Retry target load"
        >
          <StudioIcon name="refresh" size={13} />Retry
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
      <StudioGlyphTile name="info" tone="iris" />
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
  issue = null,
  describe = null,
  repairs = [],
  onRepair = () => {},
  onGoToBed = () => {},
  focusRef = null,
}) {
  const cardId = useId();
  const cardRef = useRef(null);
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
      ref={(node) => {
        cardRef.current = node;
        if (focusRef) focusRef.current = node;
      }}
      // The card is the landing spot for "go to this issue" and for a repair
      // that removes the block: it takes focus programmatically without ever
      // entering the Tab order itself.
      tabIndex={-1}
    >
      <header className="dsx-prophead">
        <span className="nm" id={`${cardId}-label`} title={label}>{label}</span>
        {/* The chip is short; the full provenance sentence — which layer, and
            which preset by name — stays available as its title and in the
            card's own hidden description. */}
        <span className={`dsx-src ${badge.tone}`} title={source.text}>{badge.label}</span>
        {canReset && allowed && (
          // A word, not a glyph. "↺" is only obvious to someone who already
          // knows what it does here; "Reset" needs no legend and survives
          // translation, zoom and a screen reader reading the row aloud.
          <button
            type="button"
            className="dsx-propreset"
            onClick={onReset}
            aria-label={`Reset ${label}. ${resetHint}`}
            title={resetHint}
          >
            Reset
          </button>
        )}
      </header>
      <div className="dsx-propbody">
        {!allowed && refusalText && (
          <div className="dsx-msg info" role="status">
            <StudioIcon name="info" size={13} />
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
        <ValidationMessage
          issue={issue}
          describe={describe}
          repairs={repairs}
          // Choosing a repair unmounts the block that held the button, so
          // focus would otherwise fall out of the Studio entirely — taking
          // Escape and undo with it. It lands on the card instead, which is
          // both where the change happened and a sensible place to continue.
          onRepair={(repair) => {
            onRepair(repair);
            cardRef.current?.focus();
          }}
          onGoToBed={onGoToBed}
          id={messageId}
        />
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
  // Owner-facing issues for this whole composition, plus the contract-driven
  // coordinate resolver the issue copy needs. Absent in fixtures that do not
  // wire them, in which case the card falls back to no issue block at all.
  issues = null,
  resolveCoordinate = null,
  effectiveValueAt = null,
  focusIssueId = null,
  // A repair is an ORDINARY set operation on the property that failed: it goes
  // through `onSet`, lands in history, and undoes like anything else. Nothing
  // here has a privileged mutation path, and no second property is ever touched.
  onGoToCoordinate = () => {},
}) {
  const blurb = copy.optional(`blurb.${section.labelKey}`);
  const count = section.propertyCount;
  const groups = useMemo(() => section.groups, [section.groups]);
  const focusCardRef = useRef(null);

  // "Go to issue" lands focus on the offending card. It fires once per request,
  // so a later re-render can never yank focus back out of whatever the owner
  // has since moved to.
  const placedFor = useRef(null);
  useEffect(() => {
    if (!focusIssueId || placedFor.current === focusIssueId) return;
    const node = focusCardRef.current;
    if (!node) return;
    placedFor.current = focusIssueId;
    node.focus();
    node.scrollIntoView({ block: "nearest" });
  }, [focusIssueId]);

  const issueFor = (property) =>
    (issues || []).find((entry) =>
      entry.issueId === designIssueId(section.surfaceKey, property.propertyKey)) || null;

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
            <StudioIcon name="revert" size={13} />
            Reset this surface{localChangeCount > 0 ? ` (${localChangeCount})` : ""}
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
                  const issue = issueFor(property);
                  const describe = issue && resolveCoordinate
                    ? describeIssue({ issue, copy, resolveCoordinate })
                    : null;
                  // Repairs are computed against the REAL beds this value
                  // failed on, at the STRICTEST floor any of them demands, so a
                  // suggestion can never fix one relationship and break another.
                  const repairs = issue && !issue.indeterminate && effectiveValueAt
                    ? repairSuggestions({
                      value: resolvedProperties[property.propertyKey]?.value,
                      backgrounds: issue.observations
                        .map((entry) => effectiveValueAt(entry.background))
                        .filter((entry) => entry !== undefined && entry !== null),
                      requiredRatio: issue.requiredRatio,
                    })
                    : [];
                  return (
                    <PropertyCard
                      key={property.propertyKey}
                      property={property}
                      copy={copy}
                      controlRegistry={controlRegistry}
                      resolved={resolvedProperties[property.propertyKey]}
                      issue={issue}
                      describe={describe}
                      repairs={repairs}
                      onRepair={(repair) => onSet(property, repair.value)}
                      onGoToBed={(bed) => onGoToCoordinate(bed.coordinate)}
                      focusRef={issue && issue.issueId === focusIssueId ? focusCardRef : null}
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

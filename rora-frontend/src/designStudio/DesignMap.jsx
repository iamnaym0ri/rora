// Variant Layer — Design Studio — the design map.
//
// One list renderer, two presentations: a persistent rail on wide plates and a
// modal sheet everywhere else. The sheet is UNMOUNTED when closed rather than
// hidden, so a closed map can never hold a focusable descendant off-canvas.
//
// Every entry still comes from the materialized contract. There is no hardcoded
// section list, no recipe branch and no raw property key on screen: a contract
// that declares one surface renders one row, and a contract with no presets has
// no Presets row at all — absent, not empty.

import { useEffect, useRef } from "react";

import { PRESETS_SECTION_ID } from "./state/designStudioMaterializer.js";

function MapRow({
  id,
  label,
  meta,
  description,
  selected,
  dirtyCount,
  issueCount,
  noPreview,
  onSelect,
  describedById,
}) {
  return (
    <>
      <button
        type="button"
        className="dsx-item"
        aria-current={selected ? "true" : undefined}
        aria-describedby={describedById}
        data-section={id}
        onClick={() => onSelect(id)}
      >
        <span className="ib">
          <b title={label}>{label}</b>
          <span>{meta}</span>
        </span>
        <span className="marks">
          {/* A surface whose preview cannot load says so on the map, not only in
              its description: it changes what the row is worth opening. */}
          {noPreview && <span className="dsx-flag ghost" data-no-preview>No preview</span>}
          {issueCount > 0 && (
            <span
              className="dsx-warn"
              title={`${issueCount} ${issueCount === 1 ? "issue" : "issues"} to fix`}
              data-issue-mark
            >!</span>
          )}
          {issueCount === 0 && dirtyCount > 0 && (
            <span className="dsx-dot" title={`${dirtyCount} changed`} data-dirty-mark />
          )}
        </span>
      </button>
      <span id={describedById} hidden>{description}</span>
    </>
  );
}

/**
 * The rows themselves, shared verbatim by the rail and the sheet.
 */
export function DesignMapList({
  materialized,
  copy,
  selectedSectionId,
  onSelectSection,
  issues,
  sectionChangeCounts,
  presetDirty,
  idPrefix = "dsx-map",
}) {
  const listRef = useRef(null);

  // Arrow-key traversal across one tab stop, as a design map should behave.
  useEffect(() => {
    const node = listRef.current;
    if (!node) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const items = [...node.querySelectorAll("button[data-section]")];
      const index = items.indexOf(document.activeElement);
      if (index < 0) return;
      event.preventDefault();
      const next = event.key === "ArrowDown"
        ? Math.min(items.length - 1, index + 1)
        : Math.max(0, index - 1);
      items[next]?.focus();
    };
    node.addEventListener("keydown", onKeyDown);
    return () => node.removeEventListener("keydown", onKeyDown);
  }, []);

  const countLabel = (count) => (count === 1 ? "1 value" : `${count} values`);

  return (
    <div className="dsx-maplist" ref={listRef}>
      {materialized.hasPresets && (
        <>
          <div className="dsx-grp">Start here</div>
          <MapRow
            id={PRESETS_SECTION_ID}
            label="Presets"
            meta={`${materialized.presets.length} frozen themes`}
            description={`${materialized.presets.length} frozen presets${presetDirty ? ", one selected" : ""}`}
            selected={selectedSectionId === PRESETS_SECTION_ID}
            dirtyCount={presetDirty ? 1 : 0}
            issueCount={0}
            onSelect={onSelectSection}
            describedById={`${idPrefix}-desc-presets`}
          />
        </>
      )}
      <div className="dsx-grp">
        {materialized.hasPresets ? "This Verse’s surfaces" : "Surfaces"}
      </div>
      {materialized.sections.map((section) => {
        const count = section.propertyCount;
        const dirtyCount = sectionChangeCounts[section.sectionId] || 0;
        const issueCount = issues.perSection[section.sectionId] || 0;
        const meta = count === 0
          ? (section.recipeOwnedProfile ? "Recipe-owned preview" : "Preview only")
          : countLabel(count);
        const description = [
          count === 0 ? "no editable values" : countLabel(count),
          issueCount ? `${issueCount} ${issueCount === 1 ? "issue" : "issues"} to fix` : null,
          dirtyCount ? `${dirtyCount} local ${dirtyCount === 1 ? "change" : "changes"}` : null,
          section.recipeOwnedProfile ? "recipe-owned preview" : null,
          section.previewSupported ? null : "no preview available",
        ].filter(Boolean).join(", ");
        return (
          <MapRow
            key={section.sectionId}
            id={section.sectionId}
            label={copy.label(section.labelKey)}
            meta={meta}
            description={description}
            selected={selectedSectionId === section.sectionId}
            dirtyCount={dirtyCount}
            issueCount={issueCount}
            noPreview={!section.previewSupported}
            onSelect={onSelectSection}
            describedById={`${idPrefix}-desc-${section.sectionId}`}
          />
        );
      })}
    </div>
  );
}

/**
 * The badge legend.
 *
 * Three marks appear on these rows and on every property card, and until now
 * the only way to learn what they meant was to hover one. It is a disclosure
 * rather than a panel: at rest it costs a single line, so the map keeps its
 * room, and it never nags, animates or demands dismissal.
 */
export function DesignMapLegend({ compact = false }) {
  return (
    <details className={`dsx-legend${compact ? " compact" : ""}`}>
      <summary>What the marks mean</summary>
      <dl>
        <div>
          <dt><span className="dsx-src custom">Custom</span></dt>
          <dd>You set this value here.</dd>
        </div>
        <div>
          <dt><span className="dsx-src inherited">Inherited</span></dt>
          <dd>It comes from the recipe or a preset.</dd>
        </div>
        <div>
          <dt><span className="dsx-warn" aria-hidden="true">!</span></dt>
          <dd>Something here needs fixing first.</dd>
        </div>
      </dl>
    </details>
  );
}

function ContractScopeCard({ materialized, compact = false }) {
  const surfaces = materialized.sections.length;
  const values = materialized.totalProperties;
  return (
    <div className={`dsx-railfoot${compact ? " compact" : ""}`}>
      <div className="k">Contract scope</div>
      <p>
        This recipe declares <b>{values} editable {values === 1 ? "value" : "values"}</b>
        {" "}across <b>{surfaces} {surfaces === 1 ? "surface" : "surfaces"}</b>.
        {" "}Nothing else on this recipe is editable here.
      </p>
      <DesignMapLegend compact={compact} />
    </div>
  );
}

export function DesignMapRail(props) {
  return (
    <nav className="dsx-rail" aria-label="Design map" data-landmark="navigation">
      <div className="dsx-railtop">
        <div className="k">Design map</div>
        {/* The whole posture of the Studio in two sentences, stated once at the
            top of the map rather than discovered by hitting a wall. */}
        <p>
          Change any visual value this recipe exposes, in the order it renders.
          Presets are starting points — exact colours are welcome.
        </p>
      </div>
      <div className="dsx-railscroll">
        <DesignMapList {...props} idPrefix="dsx-rail" />
      </div>
      <ContractScopeCard materialized={props.materialized} />
    </nav>
  );
}

/**
 * The non-wide map. Rendered only while open — never `display:none` with
 * focusable children inside it.
 */
export function DesignMapSheet({ onClose, ...props }) {
  const cardRef = useRef(null);
  const restoreRef = useRef(null);

  useEffect(() => {
    restoreRef.current = typeof document === "undefined" ? null : document.activeElement;
    const current = cardRef.current?.querySelector('[aria-current="true"]')
      || cardRef.current?.querySelector("button[data-section]");
    current?.focus();
    return () => {
      const restore = restoreRef.current;
      if (restore && typeof restore.focus === "function" && restore.isConnected) restore.focus();
    };
  }, []);

  // While the sheet is open it is the active layer: Escape closes it and Tab
  // cycles inside it. The Studio's own Escape handler never sees the key.
  useEffect(() => {
    const node = cardRef.current;
    if (!node) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...node.querySelectorAll(
        'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
      )];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    node.addEventListener("keydown", onKeyDown);
    return () => node.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="dsx-sheet"
      data-design-map-sheet
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className="dsx-sheetcard"
        role="dialog"
        aria-modal="true"
        aria-label="Design map"
        ref={cardRef}
      >
        <h3>Design map</h3>
        <DesignMapList {...props} idPrefix="dsx-sheet" />
        <ContractScopeCard materialized={props.materialized} compact />
      </div>
    </div>
  );
}

/**
 * The one-button map trigger that replaces the rail on non-wide plates.
 */
export function SurfaceMenuBar({
  label,
  meta,
  issueCount,
  onOpen,
  trailing = null,
}) {
  return (
    <div className="dsx-ctx">
      <button
        type="button"
        className="dsx-ctxbtn"
        onClick={onOpen}
        aria-haspopup="dialog"
        data-design-map-trigger
      >
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
          <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
        </svg>
        <b>{label}</b>
        <span className="dsx-meta">{meta}</span>
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 3l4 5-4 5" />
        </svg>
      </button>
      {issueCount > 0 && (
        <span className="dsx-warn" title={`${issueCount} ${issueCount === 1 ? "issue" : "issues"} to fix`} aria-hidden="true">!</span>
      )}
      {trailing}
    </div>
  );
}

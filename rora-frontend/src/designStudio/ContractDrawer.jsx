// Variant Layer — Design Studio DS-R3 — contract drawer.
//
// The recipe's design map. Every entry comes from the materialized contract:
// there is no hardcoded section list, no recipe branch, and no raw property key
// on screen. A contract that declares one surface renders one entry; a contract
// that declares no presets has no Presets row at all — absent, not empty.

import { useEffect, useRef } from "react";
import { PRESETS_SECTION_ID } from "./state/designStudioMaterializer.js";

function DrawerEntry({
  id,
  label,
  count,
  selected,
  dirtyCount,
  issueCount,
  recipeOwned,
  unsupportedPreview,
  swatch,
  onSelect,
  describedById,
}) {
  const description = [
    `${count} ${count === 1 ? "property" : "properties"}`,
    issueCount ? `${issueCount} failing ${issueCount === 1 ? "check" : "checks"}` : null,
    dirtyCount ? `${dirtyCount} local ${dirtyCount === 1 ? "change" : "changes"}` : null,
    recipeOwned ? "recipe-owned preview" : null,
    unsupportedPreview ? "no preview available" : null,
  ].filter(Boolean).join(", ");
  return (
    <>
      <button
        type="button"
        className={`st-item${selected ? " on" : ""}`}
        aria-current={selected ? "true" : undefined}
        aria-describedby={describedById}
        data-section={id}
        onClick={() => onSelect(id)}
      >
        {swatch && <span className="pv" style={swatch} aria-hidden="true" />}
        <span className="lb" title={label}>{label}</span>
        {recipeOwned && <span className="own">RECIPE</span>}
        {unsupportedPreview && <span className="own warn">NO PREVIEW</span>}
        {issueCount > 0
          ? <span className="iss">{issueCount}</span>
          : dirtyCount > 0
            ? <span className="dd" aria-hidden="true" />
            : null}
        <span className="ct">{count}</span>
      </button>
      <span id={describedById} hidden>{description}</span>
    </>
  );
}

export function ContractDrawer({
  materialized,
  copy,
  selectedSectionId,
  onSelectSection,
  issues,
  sectionChangeCounts,
  presetDirty,
  rail = false,
  overlayOpen = null,
  onToggleRail,
}) {
  const listRef = useRef(null);

  // Arrow-key traversal over one tab stop, as a design map should behave.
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

  const overlayClass = overlayOpen === null ? "" : overlayOpen ? " open" : "";
  return (
    <nav
      className={`st-drawer${rail ? " rail" : ""}${overlayClass}`}
      aria-label="Design map"
    >
      <div className="st-dhead">
        <span className="t">DESIGN MAP</span>
        {onToggleRail && (
          <button type="button" onClick={onToggleRail} aria-label={rail ? "Expand design map" : "Collapse design map"}>
            {rail ? "»" : "«"}
          </button>
        )}
      </div>
      <div className="st-dscroll" ref={listRef}>
        {materialized.hasPresets && (
          <>
            <div className="st-dsec">START</div>
            <DrawerEntry
              id={PRESETS_SECTION_ID}
              label="Presets"
              count={materialized.presets.length}
              selected={selectedSectionId === PRESETS_SECTION_ID}
              dirtyCount={presetDirty ? 1 : 0}
              issueCount={0}
              recipeOwned={false}
              unsupportedPreview={false}
              swatch={{ background: "linear-gradient(135deg,#8fa7ff,#f2f3f5 45%,#e8a34c 70%,#0b0f0c)" }}
              onSelect={onSelectSection}
              describedById="st-drawer-desc-presets"
            />
          </>
        )}
        <div className="st-dsec">{materialized.hasPresets ? "THIS VERSE" : "SURFACES"}</div>
        {materialized.sections.map((section) => (
          <DrawerEntry
            key={section.sectionId}
            id={section.sectionId}
            label={copy.label(section.labelKey)}
            count={section.propertyCount}
            selected={selectedSectionId === section.sectionId}
            dirtyCount={sectionChangeCounts[section.sectionId] || 0}
            issueCount={issues.perSection[section.sectionId] || 0}
            recipeOwned={section.recipeOwnedProfile}
            unsupportedPreview={!section.previewSupported}
            onSelect={onSelectSection}
            describedById={`st-drawer-desc-${section.sectionId}`}
          />
        ))}
        {!rail && (
          <div className="st-dnote">
            DECLARED BY THIS RECIPE&apos;S REVIEWED SHAPE CONTRACT ·{" "}
            {materialized.totalProperties} VISUAL PROPERTIES · NOTHING ELSE IS EDITABLE HERE
          </div>
        )}
      </div>
    </nav>
  );
}

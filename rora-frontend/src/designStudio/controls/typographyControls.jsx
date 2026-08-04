// Variant Layer — Design Studio DS-R3 — typography control families.
//
// The family list is the contract's declared font keys resolved through the
// repository font registry. There is no upload, no remote URL, no font file and
// no arbitrary family string: a key the projection does not know renders as a
// disabled row with a reason rather than silently falling back.
//
// The list is GROUPED, because five near-identical sans-serifs in a flat column
// look like one choice repeated. The grouping is recipe-owned knowledge read
// through the copy adapter (`fontCategory.<key>` names a stable category; the
// category's own label is `fontCategory.label.<category>`), so this control
// still names no recipe, no face and no category of its own. A recipe that
// publishes no categories gets exactly the flat list it had before.

import { useMemo } from "react";

const UNGROUPED = "__ungrouped__";

export function FontFamilyControl({ value, schema, copy, onChange, disabled, describedBy }) {
  // The sample phrase is recipe-supplied, because a face is judged against the
  // words it will actually set. The generic fallback names no recipe.
  const specimen = copy.optional("font.specimen") || "Aa Bb Cc 123";

  const groups = useMemo(() => {
    const byCategory = new Map();
    for (const key of schema.values) {
      const category = copy.optional(`fontCategory.${key}`) || UNGROUPED;
      if (!byCategory.has(category)) byCategory.set(category, []);
      byCategory.get(category).push(key);
    }
    // Contract order within a category; category order is the order categories
    // were first seen, which is the contract's own canonical key order — stable
    // across runs and never re-sorted by prose.
    return [...byCategory.entries()].map(([category, keys]) => ({
      category,
      label: category === UNGROUPED ? null : copy.label(`fontCategory.label.${category}`),
      keys,
    }));
  }, [schema.values, copy]);

  const grouped = groups.some((group) => group.category !== UNGROUPED);

  const row = (key) => {
    const stack = copy.fontStack(key);
    const selected = key === value;
    const unavailable = !stack;
    return (
      <button
        key={key}
        type="button"
        role="radio"
        aria-checked={selected}
        className={`stc-fontrow${selected ? " on" : ""}${unavailable ? " off" : ""}`}
        disabled={disabled || unavailable}
        onClick={() => onChange(key)}
        data-font={key}
      >
        {/* The specimen is set IN the face itself — a generic preview would
            make every choice look the same, which is the complaint. */}
        <span className="sp" style={{ fontFamily: stack || "inherit" }}>{specimen}</span>
        <span className="nm" title={copy.label(`font.${key}`)}>
          {copy.label(`font.${key}`).toUpperCase()}
        </span>
        {unavailable && <span className="off-reason">NOT LOADED IN THIS BUILD</span>}
      </button>
    );
  };

  return (
    // The face list scrolls. Every option inside it is unfocusable while the
    // property is refused — routine under a responsive-applicability contract —
    // so the region owns a tab stop and a name of its own, and a keyboard user
    // can still read which faces the recipe offers.
    <div
      className="stc-fontlist"
      role="radiogroup"
      aria-label="Face"
      aria-describedby={describedBy}
      tabIndex={disabled ? 0 : -1}
      data-grouped={grouped ? "true" : undefined}
    >
      {groups.map((group) => (
        <div className="stc-fontgroup" key={group.category}>
          {group.label && <div className="stc-fontcat">{group.label}</div>}
          {group.keys.map(row)}
        </div>
      ))}
    </div>
  );
}

export function FontWeightControl({ value, schema, onChange, disabled, describedBy }) {
  const names = { 400: "Regular", 500: "Medium", 600: "Semibold", 700: "Bold" };
  return (
    <select
      className="stc-select"
      value={value}
      disabled={disabled}
      aria-label="Weight"
      aria-describedby={describedBy}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {schema.values.map((weight) => (
        <option key={weight} value={weight}>
          {names[weight] ? `${names[weight]} ${weight}` : String(weight)}
        </option>
      ))}
    </select>
  );
}

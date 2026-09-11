// Variant Layer — Design Studio DS-R3 — enum and boolean control families.
//
// Segmented and select are distinct registry families with distinct loader
// keys, because a two-option choice and a long list are different interactions
// even though they carry the same value kind. Both render only the options the
// value schema declares.

import { Segmented } from "./controlPrimitives.jsx";

export function SegmentedEnumControl({ value, schema, copy, onChange, disabled, describedBy }) {
  return (
    <Segmented
      label="Choice"
      value={value}
      disabled={disabled}
      options={schema.values.map((option) => ({
        value: option,
        label: copy.label(`enum.${option}`),
      }))}
      onChange={(next) => onChange(next)}
      describedBy={describedBy}
    />
  );
}

export function SelectEnumControl({ value, schema, copy, onChange, disabled, describedBy }) {
  return (
    <select
      className="stc-select"
      value={value}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-label="Choice"
      onChange={(event) => onChange(event.target.value)}
    >
      {schema.values.map((option) => (
        <option key={option} value={option}>{copy.label(`enum.${option}`)}</option>
      ))}
    </select>
  );
}

export function BooleanControl({ value, onChange, disabled, describedBy }) {
  return (
    <button
      type="button"
      className={`stc-tog${value ? " on" : ""}`}
      role="switch"
      aria-checked={!!value}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!value)}
    >
      <span className="tr" aria-hidden="true" />
      <span className="tl">{value ? "Showing" : "Hidden"}</span>
    </button>
  );
}

// Variant Layer — Design Studio DS-R3 — shadow and Resource control families.

// Declared elevation keys only. There is no free-form CSS shadow editor: a
// shadow is an enum the recipe owns, and the chip shows the real rendered
// result so the choice is not a guess.
export function ShadowPresetControl({ value, schema, copy, onChange, disabled, describedBy }) {
  return (
    <div className="stc-shadow" role="radiogroup" aria-label="Lift" aria-describedby={describedBy}>
      {schema.values.map((key) => {
        const selected = key === value;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`stc-shbtn${selected ? " on" : ""}`}
            disabled={disabled}
            onClick={() => onChange(key)}
          >
            <span className="bx" style={{ boxShadow: copy.shadow(key) }} />
            <span>{copy.label(`shadow.${key}`).toUpperCase()}</span>
          </button>
        );
      })}
    </div>
  );
}

// Honest unavailability. DS-R3 has no Resource authority, so there is no
// picker, no file input, no upload affordance and no URL anywhere — imitating
// one would be a lie about what this phase can do.
export function ResourceImageUnavailableControl({ describedBy }) {
  return (
    <div className="stc-res" aria-describedby={describedBy}>
      <b>RESOURCE IMAGES · NOT AVAILABLE YET</b>
      Image-backed design values come from the Verse&apos;s Resource library. This Studio has no
      Resource authority, so the control stays inactive rather than imitating a picker. Reset
      still works if a local value already exists.
    </div>
  );
}

// A control the registry knows nothing about, or one whose compatibility fails.
// Only this row degrades; its neighbours keep editing normally.
export function UnsupportedControl({ controlKey, reason, describedBy }) {
  return (
    <div className="stc-res" aria-describedby={describedBy}>
      <b>CONTROL NOT AVAILABLE</b>
      This property is declared with a control this Studio version cannot offer
      ({controlKey}). {reason} The value is untouched and everything else keeps working.
    </div>
  );
}

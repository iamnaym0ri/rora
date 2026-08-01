// Variant Layer — Design Studio DS-R3 — typography control families.
//
// The family list is the contract's declared font keys resolved through the
// repository font registry. There is no upload, no remote URL, no font file and
// no arbitrary family string: a key the projection does not know renders as a
// disabled row with a reason rather than silently falling back.

export function FontFamilyControl({ value, schema, copy, onChange, disabled, describedBy }) {
  // The sample phrase is recipe-supplied, because a face is judged against the
  // words it will actually set. The generic fallback names no recipe.
  const specimen = copy.optional("font.specimen") || "Aa Bb Cc 123";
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
    >
      {schema.values.map((key) => {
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
          >
            <span className="sp" style={{ fontFamily: stack || "inherit" }}>{specimen}</span>
            <span className="nm" title={copy.label(`font.${key}`)}>
              {copy.label(`font.${key}`).toUpperCase()}
            </span>
            {unavailable && <span className="off-reason">NOT LOADED IN THIS BUILD</span>}
          </button>
        );
      })}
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

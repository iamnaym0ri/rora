// Variant Layer — Design Studio DS-R3 — colour control families.
//
// `color.solid.v1` is arbitrary hex editing within the property's declared
// formats. `color.palette.v1` is a different family on purpose: it offers only
// stable options a recipe descriptor declares, and the global Studio never
// invents a named colour for it.

import { HexField } from "./controlPrimitives.jsx";

// Neutral starting points, not recipe values: a small ramp plus black and
// white so the field is not the only way to reach a colour. Anything a
// property refuses is refused by the parser, not by this list.
const NEUTRAL_SWATCHES = Object.freeze([
  "#08090C", "#101218", "#1B2029", "#3A4150",
  "#6B7280", "#A3ABBA", "#E4E9F2", "#FFFFFF",
]);

export function SolidColorControl({ value, copy, onChange, disabled, describedBy }) {
  const recipeSwatches = copy?.colorSwatches?.();
  const swatches = Array.isArray(recipeSwatches) && recipeSwatches.length > 0
    ? recipeSwatches
    : NEUTRAL_SWATCHES;
  return (
    <div aria-describedby={describedBy}>
      {/* "Shortcuts" rather than "Colours": the eight buttons are a starting
          point, and the field beside them reaches every opaque sRGB colour.
          Naming the group honestly is the difference between a palette that
          looks like a limit and one that looks like a convenience. */}
      <div className="stc-swr" role="group" aria-label="Colour shortcuts — or type any hex value">
        {swatches.map((swatch) => {
          const selected = String(value).toUpperCase() === swatch;
          return (
            <button
              key={swatch}
              type="button"
              className={`stc-sw${selected ? " on" : ""}`}
              style={{ background: swatch }}
              aria-label={swatch}
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onChange(swatch)}
            />
          );
        })}
        <HexField value={value} label="Hex value" disabled={disabled} onCommit={onChange} />
      </div>
    </div>
  );
}

export function PaletteColorControl({ value, schema, copy, onChange, disabled, describedBy }) {
  const options = Array.isArray(schema.values) ? schema.values : [];
  if (options.length === 0) {
    return (
      <div className="stc-res" aria-describedby={describedBy}>
        <b>PALETTE UNAVAILABLE</b>
        This property uses the palette family, but its recipe has not published a palette
        descriptor yet. The global Studio does not invent named colours, so nothing is offered.
      </div>
    );
  }
  return (
    <div className="stc-swr" role="radiogroup" aria-label="Palette" aria-describedby={describedBy}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={option === value}
          className={`stc-palette${option === value ? " on" : ""}`}
          disabled={disabled}
          onClick={() => onChange(option)}
        >
          {copy.label(`palette.${option}`)}
        </button>
      ))}
    </div>
  );
}

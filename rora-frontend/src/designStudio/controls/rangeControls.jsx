// Variant Layer — Design Studio DS-R3 — numeric control families.
//
// Number, length, radius and spacing stay four distinct registry families even
// though they share one primitive: they carry different units, different
// meanings and — when a recipe wants it — different future affordances. The
// bounds, step and unit on screen are always the property's own.

import { SliderWithTwin } from "./controlPrimitives.jsx";

function RangeFamily({ value, schema, onChange, disabled, describedBy, label, gestureKey }) {
  return (
    <div aria-describedby={describedBy}>
      <SliderWithTwin
        value={value}
        min={schema.min}
        max={schema.max}
        step={schema.step}
        unit={schema.unit === "unitless" ? "" : schema.unit}
        label={label}
        disabled={disabled}
        onGesture={gestureKey}
        onCommit={onChange}
      />
    </div>
  );
}

export function NumberRangeControl(props) {
  return <RangeFamily {...props} label="Value" gestureKey="number" />;
}

export function LengthRangeControl(props) {
  return <RangeFamily {...props} label="Size" gestureKey="length" />;
}

export function RadiusRangeControl(props) {
  return <RangeFamily {...props} label="Corner radius" gestureKey="radius" />;
}

export function SpacingRangeControl(props) {
  return <RangeFamily {...props} label="Spacing" gestureKey="spacing" />;
}

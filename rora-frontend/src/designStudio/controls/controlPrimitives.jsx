// Variant Layer — Design Studio DS-R3 — shared control primitives.
//
// Interaction idioms shared by the registry-owned control families. Two rules
// hold everywhere:
//   1. a control never widens what the contract declared — bounds, units, steps
//      and option lists are rendered *from* the value schema, never invented;
//   2. a control never clamps silently. Out-of-bounds keyed input stays visible
//      in the field with an inline reason and emits no operation at all.

import { useEffect, useId, useRef, useState } from "react";

import { StudioIcon } from "../StudioIcons.jsx";

export const HEX6 = /^#[0-9a-fA-F]{6}$/;

export function Segmented({ value, options, onChange, label, disabled = false }) {
  const groupRef = useRef(null);
  const onKeyDown = (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = options.findIndex((option) => String(option.value) === String(value));
    const next = event.key === "ArrowRight"
      ? (index + 1) % options.length
      : (index - 1 + options.length) % options.length;
    onChange(options[next].value);
    const buttons = groupRef.current?.querySelectorAll("button");
    buttons?.[next]?.focus();
  };
  return (
    <div
      className="stc-seg"
      role="radiogroup"
      aria-label={label}
      ref={groupRef}
      onKeyDown={onKeyDown}
    >
      {options.map((option) => {
        const selected = String(option.value) === String(value);
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            className={selected ? "on" : ""}
            disabled={disabled}
            onClick={() => onChange(option.value)}
          >
            {/* No selection dot. `aria-checked`, the filled background and the
                accent border already carry the state three ways; a bullet only
                shifted the label a few pixels every time the choice changed. */}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

// A numeric field that refuses rather than clamps. `commit` is only called with
// a value the declared schema accepts; anything else surfaces a reason.
export function NumericField({
  value,
  min,
  max,
  step = 1,
  unit,
  label,
  onCommit,
  width,
  disabled = false,
}) {
  const [text, setText] = useState(String(value));
  const [reason, setReason] = useState(null);
  useEffect(() => {
    setText(String(value));
    setReason(null);
  }, [value]);

  const handle = (raw) => {
    setText(raw);
    if (raw.trim() === "") {
      setReason(null);
      return;
    }
    const numeric = Number(raw);
    if (!Number.isFinite(numeric)) {
      setReason("Enter a number.");
      return;
    }
    if (typeof min === "number" && numeric < min) {
      setReason(`Below the ${min}${unit || ""} minimum this property allows.`);
      return;
    }
    if (typeof max === "number" && numeric > max) {
      setReason(`Above the ${max}${unit || ""} maximum this property allows.`);
      return;
    }
    if (typeof step === "number" && step > 0) {
      const base = typeof min === "number" ? min : 0;
      const offset = Math.abs(((numeric - base) / step) % 1);
      if (offset > 1e-9 && Math.abs(offset - 1) > 1e-9) {
        setReason(`This property moves in steps of ${step}${unit || ""}.`);
        return;
      }
    }
    setReason(null);
    onCommit(numeric);
  };

  return (
    <>
      <span className="stc-num" style={width ? { width } : undefined}>
        <input
          value={text}
          inputMode="decimal"
          aria-label={label}
          aria-invalid={reason ? "true" : undefined}
          disabled={disabled}
          onChange={(event) => handle(event.target.value)}
        />
        {unit && <span>{unit}</span>}
      </span>
      {reason && (
        <span className="st-vmsg bad inline" role="status">
          <StudioIcon name="alert" size={12} /><span>{reason}</span>
        </span>
      )}
    </>
  );
}

// The exact-colour field. Any of the 16,777,216 opaque sRGB colours is welcome
// here — the swatches beside it are shortcuts, never the allowed set. What it
// refuses is not taste but syntax: a CSS function, a variable reference, a URL,
// a selector or any other executable string is simply not a colour, and the
// same six-digit test that guards it here guards it again in the parser.
export function HexField({ value, label, onCommit, disabled = false }) {
  const [text, setText] = useState(String(value ?? ""));
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setText(String(value ?? ""));
    setInvalid(false);
  }, [value]);
  const handle = (raw) => {
    // A rejected value STAYS in the field. Someone mid-way through typing
    // "#7C3AE" has not made a mistake to be undone for them, and someone who
    // pasted something wrong needs to see what they pasted to fix it.
    setText(raw);
    if (HEX6.test(raw)) {
      setInvalid(false);
      onCommit(raw.toUpperCase());
      return;
    }
    setInvalid(true);
  };
  return (
    <>
      <span className="stc-hex">
        <i style={{ background: invalid ? "transparent" : text }} aria-hidden="true" />
        <input
          value={text}
          aria-label={label}
          aria-invalid={invalid ? "true" : undefined}
          disabled={disabled}
          spellCheck="false"
          onChange={(event) => handle(event.target.value)}
        />
      </span>
      {invalid && (
        <span className="st-vmsg bad inline" role="status">
          <StudioIcon name="alert" size={12} />
          <span>Enter a six-digit colour such as #7C3AED.</span>
        </span>
      )}
    </>
  );
}

export function SliderWithTwin({
  value,
  min,
  max,
  step,
  unit,
  label,
  onCommit,
  onGesture,
  disabled = false,
}) {
  const id = useId();
  return (
    <div className="stc-rng">
      <input
        type="range"
        id={id}
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        disabled={disabled}
        onChange={(event) => onCommit(Number(event.target.value), { gestureKey: onGesture })}
      />
      <NumericField
        value={value}
        min={min}
        max={max}
        step={step}
        unit={unit}
        label={`${label}, exact value`}
        onCommit={onCommit}
        disabled={disabled}
      />
      <span className="stc-bounds">{min}–{max}{unit ? ` ${unit}` : ""}</span>
    </div>
  );
}

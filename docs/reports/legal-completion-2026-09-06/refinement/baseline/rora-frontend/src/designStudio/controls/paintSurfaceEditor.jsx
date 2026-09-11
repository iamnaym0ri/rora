// Variant Layer — Design Studio DS-R3 — surface paint editor (paint.surface.v1).
//
// The complete editor for the repository's bounded paint value: solid, linear
// gradient and radial gradient, two to five strictly increasing stops, integer
// degrees where 360 canonicalizes to 0, and a circle/ellipse focal point in
// 0–1 space. Every field the schema declares has a precise keyboard path, so
// there is no drag-only capability anywhere — the stop rail is a convenience
// over the numeric twin, never the only way in.
//
// Contrast is not computed here. The authority is the resolver's whole-field
// lower bound; this editor only emits values.

import { useEffect, useState } from "react";
import { HEX6, HexField, NumericField, Segmented } from "./controlPrimitives.jsx";
import { StudioIcon } from "../StudioIcons.jsx";

const MODE_ORDER = ["solid", "linear_gradient", "radial_gradient"];
const MODE_LABELS = { solid: "SOLID", linear_gradient: "LINEAR", radial_gradient: "RADIAL" };

const MAX_STOPS = 5;
const MIN_STOPS = 2;

const FOCAL_GRID = [
  [0, 0], [0.5, 0], [1, 0],
  [0, 0.5], [0.5, 0.5], [1, 0.5],
  [0, 1], [0.5, 1], [1, 1],
];

function blend(left, right) {
  const parse = (hex) => [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  const a = parse(left);
  const b = parse(right);
  return `#${a.map((value, index) =>
    Math.round((value + b[index]) / 2).toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

function darken(hex) {
  const parse = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  return `#${parse.map((value) =>
    Math.round(value * 0.45).toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

function stopsOf(value) {
  if (value?.mode === "solid") {
    return [
      { position: 0, color: value.color },
      { position: 1, color: darken(value.color) },
    ];
  }
  return value?.stops ? value.stops.map((stop) => ({ ...stop })) : [];
}

function railCss(value) {
  const stops = value.mode === "solid"
    ? [{ position: 0, color: value.color }, { position: 1, color: value.color }]
    : value.stops;
  return `linear-gradient(90deg,${stops
    .map((stop) => `${stop.color} ${(stop.position * 100).toFixed(2)}%`).join(",")})`;
}

// Mode conversion preserves colour intent without ever violating the schema:
// solid seeds a valid two-stop ramp, and linear/radial keep their stops.
function convert(value, mode) {
  if (mode === value.mode) return value;
  if (mode === "solid") {
    return { mode: "solid", color: value.stops?.[0]?.color || "#101218" };
  }
  const stops = stopsOf(value);
  if (mode === "linear_gradient") {
    return { mode: "linear_gradient", angle: value.angle ?? 180, stops };
  }
  return {
    mode: "radial_gradient",
    shape: value.shape || "circle",
    focalPoint: value.focalPoint || { x: 0.5, y: 0.3 },
    stops,
  };
}

export function Control({ value, schema, onChange, disabled = false, describedBy }) {
  const [selected, setSelected] = useState(0);
  const current = value && typeof value === "object" ? value : { mode: "solid", color: "#101218" };
  const [angleText, setAngleText] = useState(null);

  useEffect(() => {
    setSelected((index) => Math.min(index, Math.max(0, stopsOf(current).length - 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current.mode]);

  // The contract canonicalizes its declared modes alphabetically. Offer them in
  // increasing complexity instead — solid first — because that is the order a
  // person reasons about a surface in, not "linear, radial, solid".
  const modes = MODE_ORDER
    .filter((mode) => (schema.modes || []).includes(mode))
    .map((mode) => ({ value: mode, label: MODE_LABELS[mode] }));

  const commit = (next, options) => onChange(next, options);
  const stops = current.mode === "solid" ? [] : current.stops;

  const setStops = (nextStops, options) => commit({ ...current, stops: nextStops }, options);

  const moveStop = (index, delta) => {
    const next = stops.map((stop, position) => (position === index
      ? { ...stop, position: Math.min(1, Math.max(0, Number((stop.position + delta).toFixed(4)))) }
      : stop));
    // Strictly increasing positions are a schema rule, so refuse the move
    // rather than emitting a value the parser would reject.
    const ordered = next.every((stop, position) =>
      position === 0 || stop.position > next[position - 1].position);
    if (!ordered) return;
    setStops(next, { gestureKey: `stop-${index}` });
  };

  const addStop = () => {
    if (stops.length >= MAX_STOPS) return;
    const index = Math.min(selected, stops.length - 2);
    const left = stops[index];
    const right = stops[index + 1];
    const position = Number(((left.position + right.position) / 2).toFixed(4));
    if (position <= left.position || position >= right.position) return;
    const next = [...stops];
    next.splice(index + 1, 0, { position, color: blend(left.color, right.color) });
    setStops(next);
    setSelected(index + 1);
  };

  const removeStop = () => {
    if (stops.length <= MIN_STOPS) return;
    setStops(stops.filter((_, index) => index !== selected));
    setSelected(Math.max(0, selected - 1));
  };

  const angleValue = angleText === null ? String(current.angle ?? 0) : angleText;
  const angleNumber = Number(angleValue);
  const angleInvalid = angleValue.trim() !== ""
    && (!Number.isInteger(angleNumber) || angleNumber < 0 || angleNumber > 360);

  return (
    <div className="stc-paint" aria-describedby={describedBy}>
      <Segmented
        label="Paint mode"
        value={current.mode}
        options={modes}
        onChange={(mode) => commit(convert(current, mode))}
        disabled={disabled}
      />

      {current.mode === "solid" ? (
        <div className="stc-solidrow">
          <HexField
            value={current.color}
            label="Surface colour"
            disabled={disabled}
            onCommit={(hex) => commit({ mode: "solid", color: hex })}
          />
        </div>
      ) : (
        <div className="stc-grad">
          <div
            className="stc-rail"
            style={{ background: railCss(current) }}
            role="group"
            aria-label={`Gradient stops, ${stops.length} of ${MAX_STOPS}`}
          >
            {stops.map((stop, index) => (
              <button
                key={index}
                type="button"
                className={`stc-stop${index === selected ? " on" : ""}`}
                style={{ left: `${stop.position * 100}%`, "--sc": stop.color }}
                aria-label={`Stop ${index + 1} at ${Math.round(stop.position * 100)} percent, ${stop.color}`}
                aria-pressed={index === selected}
                disabled={disabled}
                onClick={() => setSelected(index)}
                onFocus={() => setSelected(index)}
                onKeyDown={(event) => {
                  const large = event.shiftKey ? 0.1 : 0.01;
                  if (event.key === "ArrowLeft") {
                    event.preventDefault();
                    moveStop(index, -large);
                  } else if (event.key === "ArrowRight") {
                    event.preventDefault();
                    moveStop(index, large);
                  } else if (event.key === "Delete" || event.key === "Backspace") {
                    event.preventDefault();
                    setSelected(index);
                    removeStop();
                  }
                }}
              />
            ))}
          </div>

          <div className="stc-stoprow">
            <span className="st-pval">STOP {selected + 1}/{stops.length}</span>
            <HexField
              value={stops[selected]?.color || "#000000"}
              label={`Stop ${selected + 1} colour`}
              disabled={disabled}
              onCommit={(hex) => setStops(stops.map((stop, index) =>
                (index === selected ? { ...stop, color: hex } : stop)))}
            />
            <NumericField
              value={Math.round((stops[selected]?.position ?? 0) * 100)}
              min={0}
              max={100}
              step={1}
              unit="%"
              label={`Stop ${selected + 1} position`}
              disabled={disabled}
              onCommit={(percent) => {
                const next = stops.map((stop, index) =>
                  (index === selected ? { ...stop, position: percent / 100 } : stop));
                const ordered = next.every((stop, index) =>
                  index === 0 || stop.position > next[index - 1].position);
                if (ordered) setStops(next);
              }}
            />
            <button
              type="button"
              className="stc-mini"
              onClick={addStop}
              disabled={disabled || stops.length >= MAX_STOPS}
            >
              + STOP
            </button>
            <button
              type="button"
              className="stc-mini"
              onClick={removeStop}
              disabled={disabled || stops.length <= MIN_STOPS}
            >
              REMOVE
            </button>
          </div>

          {current.mode === "linear_gradient" && (
            <div className="stc-angle">
              <span
                className="stc-dial"
                style={{ "--ang": `${current.angle ?? 0}deg` }}
                aria-hidden="true"
              />
              <span className="stc-num">
                <input
                  value={angleValue}
                  inputMode="numeric"
                  aria-label="Gradient angle in degrees, 0 to 359"
                  aria-invalid={angleInvalid ? "true" : undefined}
                  disabled={disabled}
                  onChange={(event) => {
                    const raw = event.target.value;
                    setAngleText(raw);
                    const numeric = Number(raw);
                    if (raw.trim() === "" || !Number.isInteger(numeric)) return;
                    if (numeric < 0 || numeric > 360) return;
                    // 360 is the same paint as 0; the parser canonicalizes it,
                    // and clearing the local text means no phantom 360 state.
                    setAngleText(null);
                    commit({ ...current, angle: numeric });
                  }}
                  onBlur={() => setAngleText(null)}
                />
                <span>°</span>
              </span>
              <span className="stc-bounds">0–359 · 360° reads as 0°</span>
              {angleInvalid && (
                <span className="st-vmsg bad inline" role="status">
                  <StudioIcon name="alert" size={12} />
                  <span>
                    {angleValue}° is not a valid angle. This property accepts whole degrees
                    0–359; 360° canonicalizes to 0°.
                  </span>
                </span>
              )}
            </div>
          )}

          {current.mode === "radial_gradient" && (
            <div className="stc-angle radial">
              <Segmented
                label="Gradient shape"
                value={current.shape}
                options={[
                  { value: "circle", label: "CIRCLE" },
                  { value: "ellipse", label: "ELLIPSE" },
                ]}
                onChange={(shape) => commit({ ...current, shape })}
                disabled={disabled}
              />
              <span className="stc-focal" role="radiogroup" aria-label="Focal position">
                {FOCAL_GRID.map(([x, y]) => {
                  const on = current.focalPoint?.x === x && current.focalPoint?.y === y;
                  return (
                    <button
                      key={`${x}-${y}`}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      className={on ? "on" : ""}
                      aria-label={`Focus ${x * 100} percent, ${y * 100} percent`}
                      disabled={disabled}
                      onClick={() => commit({ ...current, focalPoint: { x, y } })}
                    />
                  );
                })}
              </span>
              <NumericField
                value={Math.round((current.focalPoint?.x ?? 0.5) * 100)}
                min={0}
                max={100}
                step={1}
                unit="x%"
                label="Focal point X percent"
                disabled={disabled}
                onCommit={(percent) => commit({
                  ...current,
                  focalPoint: { ...current.focalPoint, x: percent / 100 },
                })}
              />
              <NumericField
                value={Math.round((current.focalPoint?.y ?? 0.5) * 100)}
                min={0}
                max={100}
                step={1}
                unit="y%"
                label="Focal point Y percent"
                disabled={disabled}
                onCommit={(percent) => commit({
                  ...current,
                  focalPoint: { ...current.focalPoint, y: percent / 100 },
                })}
              />
            </div>
          )}

          <div className="stc-kbd">
            <b>TAB</b> stops · <b>←→</b> move 1% · <b>SHIFT+←→</b> 10% · <b>DEL</b> remove ·
            every drag has a numeric twin
          </div>
        </div>
      )}
    </div>
  );
}

export const __test__ = { convert, blend, railCss, HEX6 };

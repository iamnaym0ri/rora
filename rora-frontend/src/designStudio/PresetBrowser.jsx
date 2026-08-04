// Variant Layer — Design Studio — preset browser.
//
// A scannable ROW LIST beside the live composition specimen, not a gallery that
// consumes the workspace. Comparing two presets should be preview-led: you read
// the difference on the specimen, not on eleven thumbnails competing with it.
//
// Presets are coordinated drafts, not locked skins. Each row's colour signature
// is derived from that preset's own expansion through the resolver, so it is
// deterministic and always theme-true — no screenshots, nothing to go stale.
//
// The canonical base is pinned first, dashed and labelled a reference. It is not
// an eleventh preset: selecting it clears the local draft.
//
// This component names no recipe. The signature reads whichever surfaces the
// contract happens to declare, in the contract's own order.

import { useMemo } from "react";

// The contract's `paint` value kind, rendered generically. A plain string is a
// colour; anything else is a declared paint object.
function paintValueToCss(value) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return null;
  const stops = Array.isArray(value.stops)
    ? value.stops
      .map((stop) => `${stop.color} ${Number((stop.position * 100).toFixed(2))}%`)
      .join(", ")
    : null;
  if (value.mode === "solid" && typeof value.color === "string") return value.color;
  if (value.mode === "linear_gradient" && stops) {
    return `linear-gradient(${value.angle ?? 180}deg, ${stops})`;
  }
  if (value.mode === "radial_gradient" && stops) {
    const x = Number(((value.focalPoint?.x ?? 0.5) * 100).toFixed(2));
    const y = Number(((value.focalPoint?.y ?? 0.5) * 100).toFixed(2));
    return `radial-gradient(${value.shape || "circle"} at ${x}% ${y}%, ${stops})`;
  }
  return null;
}

const BAND_COUNT = 3;

/**
 * Three bands taken from the first three declared surfaces that actually carry a
 * paintable value, in contract order. A recipe with one surface renders one band.
 */
export function signatureBands(surfaces, sectionOrder) {
  const bands = [];
  for (const surfaceKey of sectionOrder) {
    if (bands.length >= BAND_COUNT) break;
    const values = surfaces?.[surfaceKey];
    if (!values) continue;
    for (const value of Object.values(values)) {
      const css = paintValueToCss(value);
      if (css) {
        bands.push(css);
        break;
      }
    }
  }
  return bands;
}

function PresetSignature({ surfaces, sectionOrder }) {
  const bands = useMemo(
    () => signatureBands(surfaces, sectionOrder),
    [surfaces, sectionOrder],
  );
  return (
    <span className="dsx-sig" aria-hidden="true" data-bands={bands.length}>
      {bands.length === 0
        ? <i />
        : bands.map((background, index) => (
          // Bands are positional, not identities: two surfaces may legitimately
          // resolve to the same colour in the same preset, so the index is the
          // only stable key here.
          <i key={`band-${index}`} style={{ background }} />
        ))}
    </span>
  );
}

function PresetRow({
  presetKey,
  name,
  character,
  meta,
  flag,
  flagTone,
  surfaces,
  sectionOrder,
  selected,
  base,
  onSelect,
  onPeek,
  onPeekEnd,
}) {
  return (
    <button
      type="button"
      className={`dsx-pcard${base ? " base" : ""}`}
      aria-pressed={selected}
      data-preset={presetKey}
      onClick={onSelect}
      onMouseEnter={onPeek}
      onMouseLeave={onPeekEnd}
      onFocus={onPeek}
      onBlur={onPeekEnd}
    >
      <PresetSignature surfaces={surfaces} sectionOrder={sectionOrder} />
      <span className="pb">
        <b>{name}</b>
        <span>{character}</span>
        {meta && <em>{meta}</em>}
      </span>
      <span className="pm">
        {flag && <span className={`dsx-flag ${flagTone}`}>{flag}</span>}
      </span>
    </button>
  );
}

export function PresetBrowser({
  presets,
  copy,
  baseSurfaces,
  surfacesForPreset,
  selectedPresetKey,
  modified,
  onSelectPreset,
  onSelectBase,
  onPeek = () => {},
  isClean,
  sectionOrder = null,
}) {
  // Contract order, derived from the base composition itself so the browser
  // needs no separate section list.
  const order = useMemo(
    () => sectionOrder || Object.keys(baseSurfaces || {}),
    [sectionOrder, baseSurfaces],
  );
  const endPeek = () => onPeek(undefined);

  return (
    <>
      <div className="dsx-insphead">
        <div className="row">
          <h2>Presets</h2>
          <span className="cnt">{presets.length} frozen · 1 reference</span>
        </div>
        <p>
          A preset is one atomic, reversible draft event. Selecting one replaces
          the whole local draft; editing afterwards keeps its provenance.
        </p>
      </div>
      <div className="dsx-inspscroll" data-landmark="region: presets">
        <div className="dsx-presets" role="group" aria-label="Presets">
          <PresetRow
            presetKey="__base__"
            base
            name="Recipe default"
            character="The canonical base every preset resolves against. Not a preset — selecting it clears the local preview."
            surfaces={baseSurfaces}
            sectionOrder={order}
            selected={isClean}
            flag={isClean ? "Current" : "Reference"}
            flagTone={isClean ? "on" : "ghost"}
            onSelect={onSelectBase}
            onPeek={() => onPeek(null)}
            onPeekEnd={endPeek}
          />
          {presets.map((preset) => {
            const selected = selectedPresetKey === preset.presetKey;
            const setCount = preset.setProperties?.length || 0;
            const inheritedCount = preset.inheritedProperties?.length || 0;
            return (
              <PresetRow
                key={preset.presetKey}
                presetKey={preset.presetKey}
                name={copy.label(preset.labelKey)}
                character={copy.label(preset.descriptionKey)}
                meta={`${setCount} set · ${inheritedCount} inherited`}
                surfaces={surfacesForPreset(preset.presetKey)}
                sectionOrder={order}
                selected={selected}
                flag={preset.degradedReason
                  ? preset.degradedReason
                  : selected
                    ? (modified ? "Modified" : "Previewing")
                    : `v${preset.version}`}
                flagTone={preset.degradedReason
                  ? "mod"
                  : selected
                    ? (modified ? "mod" : "on")
                    : "ghost"}
                onSelect={() => onSelectPreset(preset.presetKey)}
                onPeek={() => onPeek(preset.presetKey)}
                onPeekEnd={endPeek}
              />
            );
          })}
        </div>
        <div className="dsx-notice">
          <span className="g" aria-hidden="true">◫</span>
          <h3>Reading a preset row</h3>
          <p>
            The bands are that preset’s own resolved surface beds, in contract
            order. <b>Set</b> counts the coordinates the preset states;
            {" "}<b>inherited</b> counts the ones it deliberately leaves to the
            recipe base.
          </p>
        </div>
      </div>
    </>
  );
}

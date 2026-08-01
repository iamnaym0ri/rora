// Variant Layer — Design Studio DS-R3 — preset browser.
//
// Presets are coordinated drafts, not locked skins. Each card's thumbnail is a
// live mini-composition rendered from that preset's own expansion, so it is
// deterministic and always theme-true — no screenshots, nothing to go stale.
//
// The canonical base is pinned first, dashed and labelled a reference. It is
// not an eleventh preset: selecting it clears the local draft.
//
// The thumbnail component is injected, not imported: a preset thumbnail is a
// recipe-owned composition preview reached through the preview registry, so
// this global component names no recipe and imports no recipe module.

function PresetCard({
  presetKey,
  name,
  character,
  version,
  Thumbnail,
  surfaces,
  selected,
  modified,
  degradedReason,
  onSelect,
}) {
  return (
    <button
      type="button"
      className={`st-pcard${selected ? " on" : ""}`}
      aria-pressed={selected}
      data-preset={presetKey}
      onClick={onSelect}
    >
      <span className="th">
        <Thumbnail surfaces={surfaces} />
        <span className="tag">v{version} · FROZEN</span>
        {selected && <span className="sel">{modified ? "MODIFIED" : "PREVIEWING"}</span>}
      </span>
      <span className="bd">
        <span className="nm">{name}</span>
        <span className="ch">{character}</span>
        {degradedReason
          ? <span className="a11y warn">◐ {degradedReason}</span>
          : <span className="a11y">✓ RENDERS FROM THE FROZEN v1 DESCRIPTOR</span>}
      </span>
    </button>
  );
}

export function PresetBrowser({
  presets,
  copy,
  Thumbnail,
  baseSurfaces,
  surfacesForPreset,
  selectedPresetKey,
  modified,
  onSelectPreset,
  onSelectBase,
  isClean,
}) {
  return (
    <section className="st-insp st-preswrap" aria-label="Presets">
      <div className="st-presrow">
        <button
          type="button"
          className={`st-pcard base${isClean ? " on" : ""}`}
          aria-pressed={isClean}
          data-preset="__base__"
          onClick={onSelectBase}
        >
          <span className="th">
            <Thumbnail surfaces={baseSurfaces} />
            <span className="tag">REFERENCE</span>
            {isClean && <span className="sel">CURRENT</span>}
          </span>
          <span className="bd">
            <span className="nm">Recipe default</span>
            <span className="ch">
              The canonical base every preset resolves against. Not a preset — selecting it
              clears the local preview.
            </span>
          </span>
        </button>
        {presets.map((preset) => (
          <PresetCard
            key={preset.presetKey}
            presetKey={preset.presetKey}
            name={copy.label(preset.labelKey)}
            character={copy.label(preset.descriptionKey)}
            version={preset.version}
            Thumbnail={Thumbnail}
            surfaces={surfacesForPreset(preset.presetKey)}
            selected={selectedPresetKey === preset.presetKey}
            modified={modified}
            degradedReason={preset.degradedReason}
            onSelect={() => onSelectPreset(preset.presetKey)}
          />
        ))}
      </div>
    </section>
  );
}

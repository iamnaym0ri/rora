// Variant Layer — Design Studio — the boot frame.
//
// What a person actually sees when they open the Studio is NOT the Studio: it
// is the ~190KB lazy chunk arriving. Until now that window rendered
// `<div role="status">Loading Design Studio…</div>` — an unstyled sentence in
// the top-left corner of a 1380 × 920 black plate, which reads as a broken
// overlay rather than as a loading one.
//
// This is the frame that fills it. Three deliberate choices:
//
//   1. IT IS NOT THE STUDIO. This file must stay outside `src/designStudio/`
//      and import nothing from it, or the lazy chunk it exists to cover would
//      be pulled into the main bundle and there would be nothing left to wait
//      for. It therefore restates the plate's shape in a handful of divs rather
//      than reusing `StudioBoot`, and its styles live in `verse.css` beside the
//      overlay panel that owns the plate.
//   2. IT SHOWS SHAPE, NEVER CONTENT. A header band, a rail, a stage, an
//      inspector — the composition that is about to arrive, at the size it will
//      arrive in. It claims no surface names, no preset names and no values, so
//      it can never be wrong about what loads.
//   3. IT SAYS SO ONCE, IN WORDS. The skeleton is `aria-hidden`; a single
//      polite status line carries the meaning. A screen reader hears "Design
//      Studio is opening", not a dozen empty boxes.
//
// The rail is hidden by CSS below the wide breakpoint rather than by a
// measurement here: this frame has no ResizeObserver and must not introduce
// one — it would be a second, disagreeing source of truth about the plate.

export default function DesignStudioBootFrame() {
  return (
    <div className="v-ds-boot" data-design-studio-boot>
      <p className="v-ds-boot-sr" role="status">Design Studio is opening.</p>

      <div className="v-ds-boot-head" aria-hidden="true">
        <span className="v-ds-boot-mark" />
        <span className="v-ds-boot-title">
          <span className="v-ds-boot-sk t1" />
          <span className="v-ds-boot-sk t2" />
        </span>
      </div>

      <div className="v-ds-boot-body" aria-hidden="true">
        <div className="v-ds-boot-rail">
          <span className="v-ds-boot-sk t2" />
          {[0, 1, 2, 3, 4].map((row) => (
            <span
              className="v-ds-boot-sk row"
              key={row}
              style={{ animationDelay: `${row * 60}ms` }}
            />
          ))}
        </div>
        <div className="v-ds-boot-stage">
          <span className="v-ds-boot-sk bar" />
          <span className="v-ds-boot-sk canvas" />
        </div>
        <div className="v-ds-boot-insp">
          <span className="v-ds-boot-sk t2" />
          {[0, 1, 2].map((card) => (
            <span
              className="v-ds-boot-sk card"
              key={card}
              style={{ animationDelay: `${card * 90}ms` }}
            />
          ))}
        </div>
      </div>

      <div className="v-ds-boot-bar" aria-hidden="true">
        <span className="v-ds-boot-sk t2" />
        <span className="v-ds-boot-sk btn" />
      </div>
    </div>
  );
}

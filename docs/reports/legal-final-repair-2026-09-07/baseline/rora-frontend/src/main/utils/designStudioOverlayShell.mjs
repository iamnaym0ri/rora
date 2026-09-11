// Variant Layer — Design Studio — outer plate geometry.
//
// The Studio is not a work canvas that owns the window: it is an overlay opened
// from Command, and it adopts Command's own plate so the two read as one system.
// These are the exact literals `verseNav.jsx` opens the Command Panel with, so a
// change to Command's plate is a change to one shared constant rather than a
// silent divergence between two hand-copied shell objects.
//
// Kept in its own module (and free of JSX, React and CSS) so certification can
// import the formula and assert the rendered plate against it rather than
// against a number retyped into a test.

export const DESIGN_STUDIO_PLATE = Object.freeze({
  widthRatio: 0.92,
  widthCap: 1380,
  heightRatio: 0.88,
  heightCap: 920,
  inset: 48,
  // Below this the overlay host recomposes into a full-bleed safe-area sheet.
  phoneMaxWidth: 599.98,
  phoneInset: 6,
});

export const DESIGN_STUDIO_SHELL = Object.freeze({
  variant: "modal",
  backdrop: "blur",
  width: "min(92vw, 1380px)",
  maxWidth: "calc(100vw - 48px)",
  height: "min(88vh, 920px)",
  maxHeight: "calc(100dvh - 48px)",
  className: "v-overlay-panel--design-studio",
  ariaLabel: "Design Studio",
});

// The plate the formula above resolves to at a given viewport. `safeTop` and
// `safeBottom` model the phone sheet's safe-area insets, which are 0 on every
// certification target.
export function computeDesignStudioPlate(
  viewportWidth,
  viewportHeight,
  { safeTop = 0, safeBottom = 0 } = {},
) {
  const p = DESIGN_STUDIO_PLATE;
  if (viewportWidth <= p.phoneMaxWidth) {
    return {
      mode: "sheet",
      width: viewportWidth - p.phoneInset * 2,
      height: viewportHeight - safeTop - safeBottom - p.phoneInset * 2,
    };
  }
  return {
    mode: "bounded",
    width: Math.min(
      Math.min(viewportWidth * p.widthRatio, p.widthCap),
      viewportWidth - p.inset,
    ),
    height: Math.min(
      Math.min(viewportHeight * p.heightRatio, p.heightCap),
      viewportHeight - p.inset,
    ),
  };
}

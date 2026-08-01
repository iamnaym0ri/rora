// Variant Layer — Design Studio DS-R3 — minimal recipe specimen.
//
// The generic proof preview. It is reached through the same registry path and
// the same view model as the switchboard specimens, which is what shows the
// canvas is not switchboard-shaped machinery with a different skin.

import {
  paintToCss,
  SWITCHBOARD_FONT_STACKS,
} from "../../../../../shared/designStudio/recipes/switchboard/switchboardTokenProjection.mjs";

export const loaderKey = "loader.synthetic.minimal.canvasPreview.v1";

const MONO = '"IBM Plex Mono", ui-monospace, monospace';

export function Preview({ surfaces, content }) {
  const values = surfaces.canvas;
  const background = typeof values.noteSurface === "string"
    ? values.noteSurface
    : paintToCss(values.noteSurface);
  return (
    <div
      className="dsp-note"
      style={{
        background,
        borderRadius: `${values.noteRadius}px`,
        fontFamily: SWITCHBOARD_FONT_STACKS[values.noteFontFamily]
          || SWITCHBOARD_FONT_STACKS.ibmPlexSans,
      }}
    >
      <span className="dsp-note-eyebrow" style={{ color: values.noteTextColor, fontFamily: MONO }}>
        {content.eyebrow}
      </span>
      <p style={{ color: values.noteTextColor }}>{content.body}</p>
    </div>
  );
}

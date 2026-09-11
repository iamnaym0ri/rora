// Real Reader preview module — the WHOLE archive composition.
//
// This is the preview a preset comparison is judged on: every coordinate and
// every derived role appears together, in the reading order the real archive
// uses, so a combination that only fails in relationship (a curator paint that
// swallows its own buttons, a rail bed that loses its selected chip, an archive
// name that stops out-ranking the works) is visible here and nowhere else.

import {
  RdCurator, RdDiscussion, RdFeatured, RdIdentity, RdMast, RdRail, RdWorks,
  readSurfaces,
} from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.compositionPreview.v1";

export function Preview({ surfaces, state, frame }) {
  const view = readSurfaces(surfaces, frame);
  return (
    <div
      data-specimen="reader_composition"
      style={{
        background: view.bg,
        color: view.chrome.tx,
        fontFamily: view.uiFont,
        borderRadius: 12,
        overflow: "hidden",
      }}
    >
      <RdMast view={view} state={state} />
      <div style={{
        padding: view.narrow ? "14px 12px 20px" : "22px 24px 28px",
        display: "grid",
        gap: view.narrow ? 16 : 22,
      }}>
        <RdIdentity view={view} state={state} />
        <RdCurator view={view} state={state} />
        <RdRail view={view} state={state} />
        <RdFeatured view={view} state={state} />
        <RdWorks view={view} state={state} />
        <RdDiscussion view={view} state={state} />
      </div>
    </div>
  );
}

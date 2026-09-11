// Real Reader preview module. Addressed only through the preview registry's
// literal loader map; it exports its own loader key so the registry can verify
// it received the module it asked for, and it renders a deterministic
// public-safe specimen. It reaches no transport, no account model and no
// Command handler.

import { RdShell, readSurfaces } from "./readerPreviewPrimitives.jsx";

export const loaderKey = "loader.reader.preview.reader_shell.v1";

export function Preview({ surfaces, state, frame }) {
  return <RdShell view={readSurfaces(surfaces, frame)} state={state} />;
}

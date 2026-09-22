// Outreach draft preview — the read-only preview-mode signal (Track A / A2a).
//
// The recipe layout roots and their shared parts read this context to render a
// draft AS THE REAL RECIPE with its content areas shown as structural
// placeholders. It is `null` everywhere else, so every live Verse renders
// exactly as before: preview mode is opt-in and default-off by construction.
//
// The value is `{ recipeKey, copy }`, where `copy` is the recipe's placeholder
// vocabulary from `draftPreviewCopy.js`.

import { createContext, useContext } from "react";

export const DraftPreviewContext = createContext(null);

export function useDraftPreview() {
  return useContext(DraftPreviewContext);
}

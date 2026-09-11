// FIXTURE-ONLY entry. Mounted only by share-sheet-invite-harness.html, which is
// not a `vite build` input, so this module and everything it imports never
// enters the production bundle.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ShareSheetInviteHarnessApp from "./ShareSheetInviteHarnessApp.jsx";

createRoot(document.getElementById("ssih-root")).render(
  <StrictMode>
    <ShareSheetInviteHarnessApp />
  </StrictMode>,
);

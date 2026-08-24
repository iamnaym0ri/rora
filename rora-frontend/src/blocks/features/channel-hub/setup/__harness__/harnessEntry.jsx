// FIXTURE-ONLY entry. Mounted only by channel-hub-setup-harness.html, which is
// not a `vite build` input, so this module and everything it imports never
// enters the production bundle.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ChannelHubSetupHarnessApp from "./ChannelHubSetupHarnessApp.jsx";

createRoot(document.getElementById("chsh-root")).render(
  <StrictMode>
    <ChannelHubSetupHarnessApp />
  </StrictMode>,
);

import React from "react";
import { createRoot } from "react-dom/client";
import MainInboxOverlay from "../../../src/main/components/MainInboxOverlay.jsx";

// Real overlay/item/CSS in the mocked Main shell. Callbacks record intent only;
// they never call an API or mutate a real fixture. Refuse local dismissal so
// the same row can also be checked with keyboard input.
let root;
let host;
export function mountInboxRowFixture(event, mobileMode = true) {
  root?.unmount();
  host?.remove();
  host = document.createElement("div");
  document.querySelector(".main-shell-root").append(host);
  const calls = [];
  window.__inboxRowProbe = { calls, event };
  const record = (action) => calls.push(action);
  root = createRoot(host);
  root.render(<MainInboxOverlay
    open mobileMode={mobileMode} filter="all" events={[event]} unreadCount={3}
    onOpenEvent={() => record("open")}
    onMarkRead={() => record("read")}
    onDismiss={() => { record("dismiss"); return false; }}
    onAction={(_, action) => record(action)}
    onOpenActor={() => record("actor")}
    onClose={() => record("close")}
  />);
}

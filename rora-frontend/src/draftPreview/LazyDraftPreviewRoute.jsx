// Track A / A2a — the outreach draft preview route, loaded on demand so its
// code and stylesheet reach the browser only on `/p/:token`: no other page's
// bundle or stylesheet order changes.

import { Suspense, lazy } from "react";

const DraftPreviewRoute = lazy(() => import("./DraftPreviewRoute.jsx"));

export default function LazyDraftPreviewRoute() {
  return (
    <Suspense fallback={<div style={{ position: "fixed", inset: 0, background: "#070708" }} />}>
      <DraftPreviewRoute />
    </Suspense>
  );
}

// Reader — the typed layout-unavailable surface.
//
// Rendered when the server projected a layout identifier this build does not
// register. It is deliberately NOT a canonical fallback: silently repairing an
// unrecognized durable value would hide the fault and would render an
// arrangement the owner did not choose. It states honest truth, reveals no
// stored bytes, fabricates no archive content and asserts nothing about
// whether the archive exists or who may read it.
//
// The globally injected Command launcher is the ONLY way out of a sealed
// self-verse, so it is left untouched by this state — the Verse shell owns it
// and keeps rendering it beside this surface.

import { TriangleAlert } from "lucide-react";

export default function ReaderLayoutUnavailable({ diagnostic = null, onRetry = null }) {
  return (
    <section className="rd rd-layout-unavailable" data-recipe="reader" data-reader-surface="true"
      data-reader-layout="unavailable" data-diagnostic={diagnostic || undefined}>
      <div className="rd-scroll" role="region" aria-label="Scrollable reader content" tabIndex={0}>
        <main className="rd-page" id="rd-main" tabIndex={-1}>
          <div className="rd-empty" data-role="reader-layout-unavailable">
            <div className="ei" aria-hidden="true"><TriangleAlert size={22} /></div>
            <h3>This Reader’s layout could not be resolved</h3>
            <p>
              The archive is configured with a layout this version of Rora does not recognize,
              so nothing has been rendered in its place. Nothing about the archive, its works or
              its permissions has changed.
            </p>
            {onRetry ? (
              <div className="acts">
                <button type="button" className="rd-btn" onClick={onRetry}>Try again</button>
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </section>
  );
}

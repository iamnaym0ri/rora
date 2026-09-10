# Frontend deployment build repair — September 10, 2026

The reported Vercel error is reproducible on local commit `3f63e076fab201b81298eaea2678abb641f0e7b5`: seven files changed in that UI commit while their SHA-256 fingerprints in `shared/legal/release.json` still described the previous source. Vite's `coordinated-legal-release-check` therefore stopped before transforming any modules. Current policy body checks passed. This was a source-manifest mismatch.

Reviewed the seven diffs: settings logout controls, shared OAuth error copy, Login/Register/RegisterComplete wording, the removed inline Verse-generation provider hint, and birthday field styling. Updated only those seven fingerprints, plus the fingerprint of the guard's diagnostic change. The existing changes remain in place; this repair does not change product behavior, policy bodies, version selections, effective dates or activation readiness. [Before/after fingerprints](fingerprints.json).

The guard still rejects unreviewed source changes, missing files and changed document bodies. Its thrown error now includes the specific issue/file names so Vercel logs show what failed instead of only a generic integrity message.

Verification:

- All 245 source bindings and current document bodies pass in the actual combined workspace.
- The full `npm --prefix rora-frontend run build` succeeds, including the Command Panel prebuild checks, Vite compilation and private-data-plane postbuild check (zero forbidden findings). Existing chunk-size and mixed-import warnings remain nonfatal.
- Two isolated regression tests cover stale fingerprints, refreshed fingerprints, missing source, modified policy content and the separation between building and activating policies.
- Existing legal-release and media-runtime regression results are recorded in [verification.json](verification.json).

The fix is committed with this report. Production redeployment has not been performed here. Push the new commit with `git push origin main`; rerunning the old failed commit will retain its stale fingerprints. Unrelated dirty planning/report files were excluded.

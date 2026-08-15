# Verification summary

All commands ran from HEAD `daf31f4449266eb7ed5cc3948881d5cf2eb48f9a` on branch `main`.

## Current browser floor

Command family: Playwright Reader stabilization, closeout, participation/discussion, work-file upload, responsive/accessibility, Design Studio certification, final-polish, and work-header specs, using the active typed fixture and a unique evidence output path.

- Main run: 270 tests; 266 passed and four failed in a four-worker run lasting 38.6 minutes.
- Three failures timed out during `page.goto`/`networkidle`; the fourth missed the expected nearest page during a synthetic partial drag.
- Exact isolated rerun with one worker: 4/4 passed in 3.1 minutes, including the partial-drag settle and launcher-gutter checks. The failures are classified as concurrency-induced harness failures, not reproducible product defects.
- Evidence-only destination/state/geometry capture: all six tests passed across the full state run and isolated coarse-pointer check. The geometry record is observational and exposes the compact mast label-overflow defect; it is not a false containment assertion.
- One combined rerun of the two observational mast checks exited its browser worker with SIGSEGV before page open; each exact check then passed separately and regenerated the same ledgers. This is retained as harness isolation, not a product assertion failure.
- The active measurements record 15 axe surfaces with zero serious/critical violations, all seven target widths without document overflow, no launcher collision, coarse-pointer control-box floors, exact Reader page strides, focus containment/restoration, and reduced-motion behavior. Separate content-box measurements show mast label overflow at 390/320.

## Backend/static contract floor

Command family: Node contract tests for Reader metadata, canonical runtime, participation, Catalog/compiler, work adapter, predecessor and successor Shape Contracts, Design Studio default binding, Apply convergence, and Reader Design Studio certification.

- Ten contract files passed after the certification file was rerun with the backend `.env` it imports through the shared DB boundary.
- Embedded suite totals: 284 assertions passed across the ten files.
- The first combined launch reported 15/16 Node test files because `SUPABASE_URL` was absent from that shell; the exact certification rerun with `.env` loaded passed 16/16 assertions. No database mutation was performed.
- The predecessor Shape Contract remains frozen at 11 coordinates; the successor adds only the protected discussion surface coordinate and remains frozen at 12.

## Production build

`npm run build -- --outDir <evidence>/frontend-build-output` passed: Vite 6.4.3 transformed 2,380 modules and built in 21.02 seconds. The generated bundle directory was removed; `frontend-build.txt` retains the output. Existing large-chunk warnings remain (vendor about 983 kB and main about 2.79 MB before gzip) and are not Reader-layout failures.

## Direct logic proof

`discussion-projection-proof.json` invokes the current Reader metadata projector with `discussionEnabled: true`. The result lacks that property, makes the runtime default false, and causes the current discussion guard to reject. This is the design-blocking logic defect even though the fixture-fed discussion UI passes.

## Stale historical recon specs

The committed `reader-deep-recon.spec.ts` and `reader-deep-recon-b.spec.ts` still mock generic `/verses/feed` endpoints. Against the current typed Reader runtime they produced an empty shell: 3 passed, 3 failed, and 13 were skipped after serial failure. Their transient traces and duplicate empty-shell images were removed. Current typed-fixture suites are the browser authority.

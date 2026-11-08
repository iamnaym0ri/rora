# R2.2.7 iPhone install evidence

Exact release 1813399ec330a78223034c69073ac228effcea32.
Source and build evidence is C; the signed app install and launch are I.
No feature behavior, two-phone P2 proof or owner acceptance is asserted.

`build-inputs.json` pins the client, one-line island and native trees.
`source-integrity.json` checks 3,060 tracked frontend/shared/build-script files.
`signed-build.json` contains the artifact and asset hashes, signing and privacy checks.
`gates.json` records each relay go=true before the four build stages and install.
`install-receipt.json` is devicectl's success receipt; `install-attempt.json` prevents a blind repeat.
`preservation-comparison.json` compares the exact private journal rows, hashes and push state across all four reads.
Sanitized phase receipts omit row keys and push details. Screenshots and full journal metadata remain private, with hashes here.
`installed-entry-assets.json` verifies all five index-referenced local assets against the signed app.
`launch-receipt.json` records Main Feed, account28 and foreground liveness.
`automation-stop.json` confirms device control ended.

The read-only receipt helpers needed two local corrections: the island's expected path includes `src/main/`, and the installed entry helper needed five references plus a non-shadowing loop variable. No product byte changed, no build/install repeated, and all final verification assertions pass.

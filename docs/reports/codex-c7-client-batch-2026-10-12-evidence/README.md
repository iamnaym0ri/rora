# Consolidated client evidence

Source C83cbad5a703c9b3f9600df0d21e36af24e942f06; see the sibling report and `source-verification.json` for exact trees, ancestry and unchanged boundaries. Installed pr-15/R5 was untouched. No local result certifies actual iPhone presentation or physical acceptance.

## Reproduction

Use an isolated complete checkout of C and its normal frontend dependencies. From repository root, run `node docs/reports/codex-c7-client-batch-2026-10-12-evidence/prepare-fullscreen-harness.mjs` and `prepare-native-harness.mjs` from the same folder. They write disposable pages/configs under ignored frontend/output/playwright/c7batch. The native fixture renders the actual component/hook with controlled layout dimensions and local video204; it does not exercise media decoding.

From rora-frontend start the local server:

```text
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 47841 --strictPort --config output/playwright/c7batch/vite.config.mjs
npx --yes --package @playwright/cli playwright-cli -s=c7batch open http://127.0.0.1:47841/output/playwright/c7batch/fullscreen.html
npx --yes --package @playwright/cli playwright-cli -s=c7batch run-code --filename ../docs/reports/codex-c7-client-batch-2026-10-12-evidence/fullscreen-position.cli.js
```

Use the same run-code file option for fullscreen-boundaries.cli.js, fullscreen-jump-cancel.cli.js, dom-fullscreen.cli.js and native-fullscreen.cli.js. CLI output under `### Result` is retained as the corresponding JSON. Do not pass multiline JavaScript through shell expansion. Close the named CLI session and stop only your own verified Vite process afterward.

The position baseline used the ae96171b hook before the new repair (same hook at merge603d6b6c); the native-row baseline used the corrected hook with the pre-change native renderer. To reproduce negatives, overlay only those files in another disposable checkout. Never substitute these variants into a candidate/device build. The two controls establish missing guard/anchor behavior under explicit modeled displacement/arrival, not native event causation.

The initial actual-DOM-fullscreen probe moved the list before the entry event had been observed; its failure is retained. Final dom-fullscreen.cli.js waits for actual fullscreenchange before applying modeled displacement. Protection before that event is not established. This limitation is in the report and receipt.

`affected-scroll-tests.txt` records six existing app tests using an isolated47842 Vite config and the source's unchanged test file. The invocation was:

```text
node node_modules/@playwright/test/cli.js test --config output/playwright/c7batch/adjacent.config.ts messages-profile-return-history.spec.ts --grep "Back keeps a partially|early Jump|manual return to latest|Android inline editor"
```

The checked-in reproduction configs `adjacent.config.ts` and `adjacent-vite.config.mjs` should be copied to that ignored output folder before replay. The same hooks are exercised under mocked app APIs; no production test traffic is needed.

`review-portrait.py` and `portrait-independent-review.json` document the independent source review. `portrait-launch.bundle` retains the exact iMac source commit. `collect-inputs.mjs` copies immutable upstream receipts/reports, whose blob/SHA256 identities are recorded by `upstream-inputs.json`. `verify-source.mjs` verifies retained authored bytes/ancestries and produces the two source patches. No network/phone query is performed by these scripts.

## Proof boundaries

- New source verification: seven native-event boundary groups, one interrupted-Jump group, actual desktop DOM fullscreen, native-renderer old/new anchor control, six affected app regressions, focused lint/whitespace, independent plist review.
- Prior Android and iMac ae96171b proof is carried with source equivalence, not newly executed.
- Reduced motion is browser emulation. Native iOS lifecycle, decoded playback, actual OS settings, fullscreen transition polish and corrected-build physical closure remain pending.
- Native rows now participate in shared reading anchors, but missing channel/work device fixtures are still NOT_RUN.
- `cleanup.json` proves cleanup of this local work, not a fresh device pending-operation inspection.

The manifest hashes Git-staged bytes. Text evidence is normalized to LF; the exact binary Git bundle is retained unchanged. Upstream inputs were already LF. The report and receipt are separate published files.

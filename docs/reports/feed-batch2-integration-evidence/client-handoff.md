# Feed Batch 2 complete client handoff

Branch: `android/feed-repair-batch2`.
Complete C: `1ac209133238dac02adb3dce6e8ed616e35263f9`.
Base installed R9: `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e` / C `87a255e536564adf9e940507ee41c2d2921d4b18`.
Exact trees, changed files and evidence hashes: `publication.json`.

## iMac exact-source recheck

Review this complete C, including the Android tap fix and all seven owner requirements. `brief.md` is the full product brief; `ledger.md` is the single requirement ledger; `report.md` records implementation and limitations. Your investigation `78e7e69c49788163c26c94f1a2b76459a5f315ad` and IR-FB2-01–07 are consumed. Android retains shared React/CSS ownership. Please return exact-source findings and any native-only adaptation through the coordinator.

Focused evidence: 46 unit tests pass; isolated layout/lifecycle, keyboard coordinate/detent, font/persona, delivery/recovery and retained Inbox/nested-dismiss probes pass. Production build passes its required gates. No new lint errors; four unchanged R9 FeedSection unused declarations are documented. See the two Reader PNGs and visual.json: screenshot review additionally caught and corrected nested comments painting below the phone preview. Physical keyboard, gestures, accessibility and current authorized media bytes remain unverified.

Run the unit command in report.md. `python docs/reports/feed-batch2/prepare-probes.py` prepares the existing isolated fixture. From rora-frontend start `node node_modules/vite/bin/vite.js --config output/playwright/feed-batch2/vite.config.mjs --host 127.0.0.1 --port 4198 --strictPort`; from the root run `docs/reports/feed-batch2/run-probe.ps1 -Name <probe>`. The CLI runner is PowerShell; retained CJS probes are portable. External/API traffic is isolated and WebSockets blocked. Carry unaffected Batch 1/R9 evidence; no baseline restart or live social fixtures.

## Server assembly / deployment dependency

Consumed contract publication: `a82a1daf63ebfaa01d62c0c33d35085d391836bc`.
Required S2: `802668777139f01d7ff459203352587c58a93d35`, backend tree `326959d9a5332708882c7911f99c32c0c2baed4c`.
C retains the installed backend unchanged; S2 must be assembled separately by server.

- Fonts reuse existing account-scoped compiled membership titles plus the authorized recipeState presentation/native projectors for role-specific configuration. No extra Overview polling or Verse entry.
- Avatars use permitted native persona projection and ProtectedImage. Reader omission is corrected; no Main identity borrowing. S2 resolves native descriptors/relative URLs and generic persona isolation.
- Recovery requires S2's canonical interaction.postId through the real matcher, including initial, recovered and reconciled paths. Same operation ID/exact payload, status-first lookup and canonical deduplication remain.
- Cancel is durable local stop only. There is no supported main_comment server cancellation endpoint. Evidence remains and an unresolved stopped operation cannot become a fresh-ID duplicate.
- Only FeedSection's existing legal source binding changes in C. Preserve S2's separate backend binding when assembling; source integrity was checked across all 306 current C bindings.

S2 is a deployment dependency, not already-live behavior. Wait for matching iMac review, exact combined R and successful API rollout receipts before a dependent device build/install. Preserve website W/Aesthetic during assembly. No rollout or installation was performed by this publication.

Both phones remain R9; Android remains pr-20/account30. At the eventual coordinated safe boundary, freshly inspect signing/session/account and all legitimate drafts/pending work, then install exact combined R in place. Historical counts are not a fresh inspection. No owner retry now and no interruption of the active walkthrough. Verse notification/Overview/pagination gaps and protected evidence remain as recorded.

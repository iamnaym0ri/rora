# Release 2.2.5 W-13/W-14: preview author and creator

Phase 3 client-work. Base `1bfa75ae61974b3263f84d2ef45cc170e07b8e3f` (#1898); execution `android-mw1ertx4-k5gm5.a1`. Source is the commit containing this report. Criteria: owner walkthrough-225.md dated 2026-11-03, W-13/W-14, directive #308, PLATFORM-SWEEP r3. Walkthrough file SHA-256 `13d5ec72a5536e4f0637e473f5cbfb04143e8d8a26ada0fbdaf2467cfb621086`.

## Result

**Implemented and fixture checked:** the Verse preview author pencil is at the row's top-right, transparent with a thin white border. Its existing declared 32px size and 15px icon are retained. The general author-name button selector had overridden the width to 15px and removed the border; the actual phone fixture reproduced 15x32, border0 and a56.8125px gap from the row's right edge. Scoped icon styles restore32x32. The author text reserves space and wraps without covering the control. The keyboard focus ring remains visible. The original AnonymousAuthorEditor and its GET/Close behavior are unchanged; server-projected editable=false still hides the control.

Create Verse removes precisely the requested bottom paragraph about Assemble's processing. All three input/textarea placeholders now use the creator's existing `--vs-text-muted` token, rgba(232,238,250,.64), instead of the near-white hint token. Typed text and remaining hints retain their colors. Validation, name-to-slug behavior, private default, description guidance, optional images and all request handlers are unchanged. No generation or upload was submitted.

Register: PS-UX-WEB-423 supersedes W-13; PS-UX-WEB-424 supersedes W-14. Both proposed **fixed-unverified**. W-13/W-14 are complete on source; independent review, final build and physical parity remain. PS-3.11 remains in_progress. This checkpoint is not a client-source candidate, installed result or owner acceptance.

## Evidence and verification (I/C)

- Exact remote input fetched; seven artifact hashes match #1898. No new group inputs or server contract needed; no merge.
- Actual VersePreviewPage and VerseGenerateFlow mounted in a dev-only isolated fixture. Synthetic account900001/Verse900010, mock reads, all mutation methods refused and external requests aborted. Nine scenarios, zero page errors, zero external requests and zero mutation calls.
- Preview: embedded phone390px, phone360px at200% root text/reduced motion, standalone phone430px, tablet drawer768px, desktop rail1440px. All render32x32 with1px white border and transparent fill, right gap0; top is content padding plus1px row border. Long author name/description wraps with12px clearance. Keyboard focus, existing editor read/open/Close and noneditable negative pass. Fixture widths are browser geometry, not physical tablet or phone proof.
- Creator:390px,360px with200% text/reduced motion,1440px. All three placeholders are muted and differ from typed text. Requested paragraph absent. Empty form disabled; name/description makes Assemble available, slug remains fixture-garden, Invite only remains selected, Escape closes and returns focus. No Assemble, Save, upload, social or real API action.
- Existing `node --test tests/verseEngagement.test.mjs`:7/7 pass,0 skips/failures. Focused ESLint on changed JSX and fixture:0 errors/0 warnings. No assertions weakened or new implementation-mirroring tests. Initial browser harness checks were corrected to use keyboard Tab (rather than mouse/programmatic focus) and wait for the existing drawer transition; these were harness timing/modality issues.
- Screenshots inspected: preview-phone.png and creator-phone.png. They show the actual components with synthetic content. Scripts and structured results are in evidence/release225-preview/; screenshot raw files also under output/playwright/sweep225-preview/.
- Ordinary `npm run build`: relay android-build allowed. CP isolation17 files, operations18/18 and freeze9813/9813 pass. Vite stops before transforming any modules on exactly the two coordinated legal hash mismatches below. No new ordinary artifact, release bundle absence proof, APK/AAB or CI claim. Fixture entry is dev-only, unreferenced by application entrypoints; final bundle must still prove absence.

## Binding and build limits

The intact guard reports355/357 source bindings exact. Inherited FeedSection.jsx required hash `a41e52ffbc37518c2b0adca33702475fc2721970ddf40a19ed952317ec12617b` remains. New VerseGenerateFlow.jsx required hash `af27fb2cef5399fa5f36b110994ec64d0940f5743d6c036e10f2f79ff9bb8e8d` replaces bound `c7c395a303b9fd37503f321cf403a3e5049882809e2cede6e9815b49599edd2e`. Both are in cumulative legal-binding-request.json. Server owns the fold at final client-source; no intermediate refresh requested. **BOUND FILES FINAL: no** for the package.

activationAllowed=false, dependency lock unchanged, three Vercel deployment guards=false. Shared legal source and backend were not edited. Provider GIF source gate remains false pending reviewed server incorporation. The first check_go request used unsupported action name client-build and was denied before any build. The registered android-build action was then granted; no denial bypass or production action occurred.

Own browser sweep225-preview closed and own Vite exec/port5195 terminated. No shared listener or session changed. Browser/compiler fixtures do not certify physical touch, IME or native behavior. Those stay in the ONE final client-source parity.

## Preservation and next work

MAIN UI TOUCHED: approved W-13 Verse preview author control and W-14 Create Verse paragraph/placeholders only. Existing editor, navigation and authority preserved. SWEEP-SOCIAL ledger delta0; no device access, live product reads/writes, social actions, upload, install, environment change or user email. A16 preservation is historical only; require fresh read before future device work. Sixteen pre-existing untracked paths preserved; only named work files staged.

Skills used: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`) for isolated Chromium checks. No phone or design skill used.

Next: coordinator review of this delta, then W-07 recipe entry loading states and remaining walkthrough. W-18 call UI stays last after final fix client-source; no live calls/video. Server prerequisites and final binding fold remain; iMac retains ONE physical parity.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-preview.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-preview/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md

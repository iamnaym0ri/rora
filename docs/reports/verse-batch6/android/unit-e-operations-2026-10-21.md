# Unit E — Showcase operations and server incorporation

This is a client-progress checkpoint, not the complete Unit E slice. It incorporates server `432aa60801ad3d789c9350e91a1079c8f82616e2` (#700) and completes a coherent set of statement, work-operation, configuration and input repairs. The reserved final slice review remains available for the complete Showcase experience.

## Source and scope

- Starting source: `2f401275fd055c807bd1977c2185e13fd11ae25e`, product `583d8b0263d02f268a0adbb54e3d326757a6df57`.
- Approved server merge: `0c5e8d40e4cb25b576df7de9b48674187d3035cf`. No other server tip was merged.
- Product: 839f98c289315523d05a02e939ca07d6f56b8549 (pinned by the publication child).
- Rows moved: B6-1.04, .05, .06, .15, .16, .17, .18, .19, .22, .23, .24. All remain in progress at Stage 1 scope.
- Unit D / C / Q12 independent review remains bound to `445447c031fa76975965d89659258683d954075d`; no newer verdict was in this turn's validated inputs/inbox read. No claim that E clears that review.

## Implemented (C)

1. The signed-out wall copies `wall.share.wallUrl` into its runtime and uses `publicShowcaseShareUrl(wallUrl, "work", id)` for work links. Missing canonical URL refuses locally. No URL is fabricated from a WebView origin. Public capability and visibility remain server-owned.
2. SC-3 has a real owner/capability-filtered Menu destination and statement editor. It saves only the top-level `builder_config.tagline` plus its operation key, leaving the nested Showcase configuration and official Verse title intact. It retains dirty text on Close, persists an immutable request before send, and reads status before an exact keyed config retry.
3. The work composer persists the full request and staged image receipt before create/edit. It blocks edits to an ambiguous request, preserves it across reload and Back, and keeps pending work outside ordinary draft expiry. Closing is navigation, never server cancellation or staged-media deletion. Leaving while an image upload is still in flight preserves its receipt against the latest draft, never replaces newer text and never starts the work POST after departure. Missing local files require reselection. Definite refusal permits correction with a fresh key; committed-unavailable/mismatch/expiry keep the original record.
4. Native edit recovery compares the canonical work id, visibility, all submitted fields and resource ids. It reports an unknown review state honestly. Create recovery is read-only against the deployed pre-B6 API; matching a title is not a receipt and never authorizes another POST. Held and unknown review responses remain distinct from a plain save.
5. Feature/delete use the existing account/Verse operation journal. An unresolved operation must be checked before another is sent. Recovery reads the resource: exact featured state or a definitive 404 for deletion; denied/transient reads cannot claim success. No blind resend and no renewed CAS timestamp. A successful mutation refreshes the authoritative collection.
6. Native Showcase owns its local failure UI. A narrow opt-in request-path allowlist suppresses the competing global connection modal only for these native operations. Main requests, discussion calls, authentication/CSRF handling and error classification retain their contracts. Initial fault tests reproduced two competing failure surfaces before this repair.
7. Showcase V2's exact registered binding is now recognized by the existing client launch registry. A real V2 Studio test previously failed because the command was omitted. The V1 default order, full descriptor matching, server eligibility and structural layout lock remain intact.
8. Focus reveal now belongs to ShowcaseHost, where its root ref exists when the layout effect runs. The former child-frame hook missed its initial listener. The existing reveal algorithm and scroll owner are reused. The Android system-bar palette hook moves to that same ref owner (C only; native observation remains due). Late create responses retain their receipt without navigating after the editor has closed. Navigation after a confirmed save occurs before the refresh rather than after an await that could override a newer interaction.
9. The phone composer uses a contained single column. Light/dark form labels and selected visibility use the Verse palette; the selected label previously measured 1.09:1 in the light preset. Controls retain their own typography and accessible names.

## Verification (I / C)

- Mandatory gate immediately after merge: isolation 17/17, operations 18/18, freeze 9561/9561 (`gate-merged.txt`). Final gate: isolation 17/17, operations 18/18, freeze 9560/9562 (`gate-final.txt`, exit 1; two intended changes below).
- Pure operation/share/binding boundaries: 8/8 (`node-tests.txt`). Changed-source ESLint: exit 0 (`lint.txt`).
- Creator: 3/3 scoped cases in `studio-inputs-corrected.txt`; the same run's initial input failures are explicitly superseded, not hidden.
- Input matrix: 6/6 in `final-browser.txt`: all 3 layouts × 2 presets × 11 fields × CSS100/200%, 132 contained field checks, outer scroll 0, readable text/controls at >=4.5:1. This is synthetic 384×474 geometry and CSS enlargement, not a physical keyboard or OS font-setting claim.
- Operations: 10/10 in `final-browser.txt`; the late-staging/no-publication case adds one in `final-lifecycle-and-captures.txt`. Statement and both late-response cases pass again there. Ambiguous create/edit/feature/delete, held/unknown review and canonical public/null sharing are covered.
- Studio bound: all 6 (3 layouts × V1/V2) pass in `final-browser.txt`. Unbound image upload/readback/reopen: all 3 pass in `final-unbound-public.txt`. That supplement also passes both actual signed-out Share cases (the earlier public-route tests used an authenticated fixture shell).
- `final-browser.txt` as a whole is **22 passed, 2 fixture failures, 1 not run**. Both unbound failures were wrong reopen assumptions, corrected and passed in the 5/5 supplement. No full-run pass is claimed for the original file.
- A later capture-only run hit its shortened 45-second timeout while cold dev navigation consumed about 44 seconds, before any input assertion (`cold-start-timeout.json`). Its 4 other cases pass. The light capture was rerun with the config's established 120-second timeout; see `final-light-capture.txt`. Selected Home Rail100/200% captures are kept for both palettes. This is no production performance claim.
- Main rendered files and shared discussion props are source-equal to the starting commit; the only Main-directory delta is the exact Verse Studio binding registry. Backend/admin/iOS product trees match the approved server/native lineage. Existing frontend legal binding refreshed only for Axios; legal check reports the four inherited readiness issues, with no source mismatch and activationAllowed=false.

The test fixture isolates generated content and every write. Creator tests exercise the actual describe-first screen and its server-returned layout; they do not add a new layout selector or pretend to certify backend generation. Studio tests apply the real contract override operations to a mutable fixture, reload and reopen. Unbound coverage exercises the existing image-upload controls and preserves the stored manifest/layout; it does not certify every legacy style coordinate.

`evidence/unit-e-operations/` retains initial failures and final outcomes separately. Initial input failures established the missing reveal listener; the next run reached all eleven fields and exposed contrast failures. The initial V2 failure established the missing registered binding. Initial Creator routing revealed the existing Showcase fixture's broad `route.continue()` bypassed earlier Main mocks (a connection dialog appeared, no usable live data was obtained). It now uses `fallback()`, and new suites install an external-request guard. No real account or social mutation was used. These initial failures are not passes.

## Gates and unresolved work

- **B6-E-FREEZE-01 / E-PUBLIC-SHARE-01 closed (C/I):** the exact approved server merge passed isolation 17, operation contracts 18, freeze 9561/9561; public canonical URL/null cases pass.
- **B6-E-FREEZE-02 — server reconciliation required:** final isolation 17 and operation contracts 18 pass; freeze is 9560/9562. Exactly two intended comparisons remain: new `showcase:edit-statement` declaration and command count 201. Server should review the owner + SETTINGS_MANAGE declaration, `SHOWCASE_RUNTIME_ACTION/edit-statement` handler and SC-3 exact tagline payload, then reconcile only those entries. No baseline regenerated locally. This blocks APK build/install, not continued isolated E work.
- **E-CREATE-RECOVERY-01 — release dependency:** pre-B6 production lacks the atomic create guarantee. An ambiguous create is safely retained but cannot be settled from the collection projection. B6 atomic replay integration/status proof must be completed for the release backend; do not mark this finished recovery or transfer it to Stage 2.
- **E-LEGACY-01 — client work remains:** unbound image upload/readback is covered; L13 still requires the published client default: allow repositioning only while an upload draft exists, so dragging an existing image never falsely promises a saved change. The existing generic design page also needs its ambiguous-failure wording and V18 audit. No position-only API or new capability is requested; C6-CMD/C6-SCHEMA explicitly reserve that expansion.
- **E-COVERAGE-01 — client/iMac work remains:** complete the remaining role/task, native discussion/resource, media/access, secondary V18, input and exact Main-origin-scroll matrices. Then fresh A16 preservation and all-three-layout/two-palette/100–200% dev proof under a green gate. iMac's final paired slice review follows only when E is complete.
- Unit D review findings take priority if dispatched. No new review was inferred from a moving branch.

## Boundaries and delivery state

**MAIN UI TOUCHED: none this turn.** Prior approved Q5/Q10/Q12 bytes remain. The helper under `main/utils` changes only exact Verse Studio binding recognition; it introduces no Main layout/copy/control difference. Native-only Axios opt-in is regression-tested against Main paths. Joined Feed/Saved/Profile/Look Into discussion renderers and shared controller props are unchanged.

**VERSE DIRECTION:** D3 nested statement/editor navigation and retained drafts; D5 configured form colors; D6 a functioning SC-3 command and truthful operation states; D7 real V1/V2/unbound/Creator round-trips; D8 focus/contrast/failure-surface repairs; D10 preserved Main UI. Proof is C/I only. D4 three distinct homes carries from the foundation by source equality. The Aesthetic reference is not copied. No new creator options.

**NEW SYSTEM: none.** Existing runtime, command intent, Resource Core, recovery journal and Studio registry are reused.

V18 exceptions: visibility choices retain explicit Public/Members/Private labels; advanced-details disclosure and destination rows retain labels; destructive confirmations keep Keep work/Delete permanently. Close/save/check buttons introduced here are icon-only with accessible names and the existing 44px phone target rule. The required worded Exit Verse remains the final Menu entry. Full secondary sweep remains open.

Skill use: Playwright skill at `C:/Users/Joshua/.codex/skills/playwright/SKILL.md` informed terminal browser inspection and isolated regression work; no new design-kit skill/version was applied this turn.

Implemented: scoped changes above. Independently reviewed: no new E review. Installed/physically observed: no new APK, install, phone interaction or P2 this turn. Owner accepted: no claim. D: no deployment, environment change or migration. Legal: only changed existing frontend bindings refreshed; activationAllowed stays false; four inherited readiness issues remain.

Fresh session: `docs/batch6/agent-context/android.md` first, then this report and the Android index section.

C:/rw/main-b4/docs/reports/verse-batch6/android/unit-e-operations-2026-10-21.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-e-operations/
C:/rw/main-b4/docs/batch6/agent-context/android.md

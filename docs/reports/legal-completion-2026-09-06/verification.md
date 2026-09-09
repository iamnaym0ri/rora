# Verification record

> Updated refinement: [7 September report](refinement/report.md), [verification](refinement/verification.md) and [release runbook](refinement/release-runbook.md) supersede conflicting status/age handling below. Earlier results remain historical evidence.

All checks here are local. Backend test clients are synthetic/injected; PostgreSQL runs use new disposable embedded databases created by the proof scripts without loading `.env`. No production SQL, user data, outgoing mail/notices, paid AI or live destructive sweep was used.

| Check | Command / scope | Result |
|---|---|---|
| Account state/ownership/races | `node backend-logic/tests/legalLifecyclePgProof.mjs` | 8 proofs passed: exact 720 hours/replay; deduplicated intent/inbox keys; system/transferred Verse preservation; transfer guard; restore restrictions; concurrent claims/late restore; failed step identity; stale token fencing; all-step finalizer and anti-resurrection ledger. |
| Completion database authority | `node backend-logic/tests/legalCompletionPgProof.mjs` | 12 proofs passed: stale/replayed/immutable assent; captured FK classification; learning-off; legacy reset; self-Verse reset, including held restart markers and stale tracker-cache rejection; post object audience; public resource closure; private Main membership revocation; actual expiry cleanup; hidden/missing packets and late writes; unclassified-FK rollback; transactional purge with other-author reply and transferred media fallback. |
| Backend release boundaries | Vitest `logPrivacy.test.mjs`, `legalCompletion.test.mjs`, `signupBirthday.test.mjs`, `birthdayPolicy.test.mjs` | 29 tests passed. |
| Birthday completion | Vitest `birthdayCompletion.test.mjs` | 8 tests passed. |
| Fresh API gates | Vitest `legalAuthBoundary.test.mjs` | 7 tests passed: old clean session cache, exact recovery route/method, failed lookup, failed assent, missing/underage birthday, valid normal access. |
| Worker log sink | `python3 backend-logic/tests/legalWorkerPrivacy.test.py` | 1 test passed; real formatter AST executed with stdlib only, no worker import/model/provider/database. Nested secrets and exception values absent from output. |
| Resource Core | `node backend-logic/tests/verseResourcesContract.mjs` | 131/131 assertions passed. Existing service tests have injected clients; unrelated content-event emission warns because those optional hooks are not connected to a database in the fixture. |
| Resource storage | `node backend-logic/tests/verseResourcePrivateStorageContract.mjs` | 29/29 assertions passed; synthetic storage client, no real uploads. |
| Legal browser suite | In frontend: `npx playwright test tests/visual/legal-pages.spec.ts tests/visual/legal-update.spec.ts tests/visual/legal-completion.spec.ts` | 30/30 passed before the extra settings case. Desktop/mobile/tablet layout; original and candidate readers; keyboard; print; Axe; signup/policy return; history/help; failed assent; explicit recovery. |
| Settings-to-recovery follow-up | `npx playwright test tests/visual/legal-completion.spec.ts` | 4/4 passed, including one additional distinct case. Total distinct legal browser cases: 31. No unrelated snapshots regenerated. |
| Final candidate regeneration | `npx playwright test tests/visual/legal-update.spec.ts` | 5/5 passed again after the final reset-pause disclosure and reader regeneration. These repeat existing cases, so the distinct-case total stays 31. |
| Frontend production bundle | `npm --prefix rora-frontend run build` | Passed after final settings change; postbuild private-data-plane assertion: 65 text assets, zero forbidden findings. Existing bundle-size warning remains. |
| Landing | `npm --prefix rora-landing run build` | Passed. Only Opening/Connected text changed from task-start source; design/assets preserved. |
| Targeted frontend lint | ESLint Register, RegisterComplete, Auth, DeletionRecovery, Contact, CurrentPolicy, currentLegal, SettingsDangerZone, generic settingsBlock and AestheticPhoneSettings | Passed without diagnostics, including the final reset-control changes. |
| Backend/worker syntax | `node --check` on every changed backend/builder JavaScript module; `python3 -m py_compile embed-worker/rora_embed_worker.py` | Passed; exact JavaScript paths in `syntax-checks.json`. |
| Package verification | `python3 docs/reports/legal-update-2026-09-06/verify-package.py` | Passed. 32 flows, 127 claims, 21 findings, 22 browser families, 13 retention rules, 25 recipients; all original downstream IDs preserved; 411 sentence references; 4 archive sources; 2 current and 2 candidate hashes; internal candidate/evidence absent from production entry. |

The reproduction commands for Vitest run from `backend-logic`; browser/lint commands run from `rora-frontend`. The recorded runtime is the available local Node 24 environment; production's declared Node 22 target still requires deployment/staging verification. No `accountDeletionManifest.pgproof.mjs` live-target script was run.

## Findings corrected during verification

The initial browser run exposed missing OAuth helper functions accidentally removed with the old draft-storage helper block. Restoring those helpers fixed the blank register page. A subsequent strict locator needed to target the primary contact-email link because the new dedicated intimate-image route intentionally adds a second email link. The original birthday/signup flow was preserved; the initial theory that the tests needed an extra birthday step was discarded. The final suite passes.

The synthetic database fixture caught the preexisting UUID `verse_settings.user_id` mismatch with integer shared-account IDs. It also exercises the stricter deletion prerequisites and the expected stale/invalid transitions. A resource test needed an explicitly configured synthetic media origin, matching its existing gateway assertions. The final syntax sweep caught a containment constant before the builder script's shebang; the shebang is now first and all changed modules parse. These are resolved verification failures, not production findings.

The first completion-diff scan was overbroad: it included omitted extensions/build/virtual-environment files. Its generated patch was replaced with a constrained baseline plus intentionally created file set. The final patch excludes those artifacts. The original first-pass patch was never applied or regenerated; its separate preservation checkpoint clearly states the initial snapshot's `.patch` omission.

## Visual inspection

The existing local server on 4173 was verified as this checkout. Reviewed the candidate Privacy desktop screenshot and Terms mobile viewport, including T19, plus the public intimate-image route on a 390-pixel phone viewport. Text wraps without horizontal clipping; the mobile document remains a complete scrollable reader. Browser automation separately checks content navigation, focus, print visibility and Axe violations. Selected screenshots are saved under `verification/`.

## Limits

The schema fixture uses captured column metadata, selected real foreign keys and the captured account-delete trigger, replacing extension-specific types with simple fixture equivalents. It proves the named SQL cases, not every production constraint, adapter, storage service or distributed deployment. Byte authority is tested through SQL and the existing resource contract; historical public origin revocation/CDN invalidation is not simulated as completed. No production mailbox, provider retention option, backup expiry, a re-enabled generation-aware learning protocol or region-specific legal sufficiency has been established. See the individual remaining actions.

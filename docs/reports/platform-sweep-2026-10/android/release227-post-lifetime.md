# Round 2.2.7 — acknowledged post lifetime and final server fold

Task android-fix-continue; execution android-mw7n768w-w6f1m; causation 7b1aae40-f8e0-4bae-8b49-ce5546aeec1d (#2243). Parent 1c1bafa718ea614e8ae6572ae651c153e238d118; reviewed server bdb7840f89aa1a6c3337fe2edb2416acdc8cbf33 already merged, not merged again. Both dispatch artifact hashes were checked from exact Git blobs after fetching the branch. This is an intermediate contract-request checkpoint, not final client-source.

## Implemented — PS-FUNC-WEB-492 (supersedes PS-FUNC-APP-119)

Successful Aesthetic/image/text and Showcase publication now retain the original private draft metadata with the exact acknowledged operation, canonical post/work ID, Verse and persona before retiring the pending-send journal. No file bytes, rendered feed snapshot or signed URL are added to persistence. Failure to checkpoint retains the original pending operation. Newer drafts are never overwritten.

Mounted author surfaces reconcile their own account/Verse/persona only. Multiple mounts share a reader; background, account reset and scope departure discard late results. Each sweep reads at most four records, rotating in stable key order; no automatic Create, upload, replay or view event is part of the reader. Existing call/native activity supplies the foreground check. The current server composer-stage .3 receipt binds every selected slot to one canonical parent/outcome. Text uses its existing operation receipt; Showcase uses the private native work read. A missing/denied/expired image stage is unknown, never permission to resend. Showcase's indistinguishable hidden/deleted 404 is described only as unavailable.

Later removed/unavailable outcomes show the same generic, dismissible posting error island. Try again is status-only, never a replacement send or a second Posted celebration. Dismissal survives reload. Restore draft explicitly restores original prose/file metadata and refreshes an already mounted editor; it refuses to replace a newer draft. Showcase restoration requires image reselection and allocates no network operation. A terminal notice cannot be cleared by a stale posted response.

Author-cache expiry and eviction now report the exact operation instead of silently losing its local media. A canonical feed projection replaces missing cache content using the acknowledged ID and scoped read. The projection validates the returned parent, author/persona and Verse where supplied. Missing content leaves an in-place unknown notice rather than a guessed post or a resend. Ordinary author holds remain normal posts; no scanning/review state is displayed.

Retention is bounded deliberately: successfully acknowledged, readable publication backups use the existing private-draft retention (seven days, 50-row/768 KiB store budget). They do not consume permanent pending-action slots. Once a problem is observed its original draft/receipt is promoted to a non-expiring action; pending sends and observed failures cannot be evicted to admit another send. This is local recovery, not a permanent archive of every historical post. Original file bytes still require reselection after reload. Normal account-boundary clearing is unchanged.

## Verification

- SOURCE/FIXTURE: all 262 tracked frontend Node test files: 2,826 pass, four existing platform skips, zero failures. The new lifetime file has 27 cases. Initial broader run found seven source-harness injections missing the new reader dependency; the harnesses were updated without weakening assertions. Final complete run passes.
- FIXTURE: 33 Chromium scenarios pass: six new Aesthetic/Showcase later-outcome/reload/Restore/Dismiss cases, ten consumer recovery cases, six Aesthetic posting cases, six refusal/reload cases and five Showcase posting cases. Actual React composers, hook, durable store and error island; mocked HTTP/providers; generated colour image only. Zero external requests, page errors, real capture or RTC. Initial Showcase fixture locators named a nonexistent placeholder/button; corrected to the actual controls, with no product accommodation.
- NEGATIVE CONTROL: exact parent 1c1bafa7 fails two checks (cache expiry notification; retention of an acknowledged Showcase draft). Current source passes both. Old modules loaded from Git into memory; no checkout/reset.
- LINT: 1,969 tracked JS/JSX/MJS files, zero errors, 137 inherited warnings. Secret scan receipt is in lifetime-verification.json.
- BUILD: relay check_go permitted android-build. Ordinary npm run build:mobile ran its unchanged Command Panel precheck: isolation passed; operations contract 18/18 passed; freeze 9,812/9,813 passed. It stopped before Vite on the approved owner Verse Logs reader import. No bypass or backend edit. Mobile bundle, assembleDebug and exact-head hosted CI still require the server fold below. Previous unchanged Java/JVM/call/native evidence carries, not a new build claim.
- Legal Git-blob check: 349/357 bindings match; eight cumulative intended client mismatches. activationAllowed=false. No shared legal file edited.

## Server action — one final fold

BOUND FILES FINAL: yes, pending review corrections.

Apply the eight staged-Git-byte hashes in legal-binding-request.json / round227Posting once. Also address new PS-FUNC-WEB-494: backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json /embedded/logs/http needs exactly the additional imported helper useVersePostOutcomes. release227-final-fold-request.json gives the original file SHA256 and exact old/new HTTP object. The owner approved the 487 Post problems reader; its authority/runtime fixtures already pass. Preserve every guard and every other baseline entry. The server owns that baseline; Android did not edit it. This baseline discrepancy is a build integration finding, not evidence of a new unauthorized API route.

After the server source lands, Android incorporates it once and runs the guarded ordinary mobile build, assembleDebug, any affected checks, and full required hosted CI on one client-source without skip-ci. No final client-source with a red gate. Native766 ba8ca5ca remains the reviewed iOS assembly input; no iOS edits here.

## Limits and preservation

Implemented and fixture-tested are separate from independent review, installed observation and owner acceptance. No phone access, install, production action, migration application, environment change or user email. SWEEP-SOCIAL ledger delta: zero. All 38 inherited unrelated untracked status rows remain. Owned Vite fixture PID22604 was command-verified and stopped. Main UI touched: only the owner-approved posting error island's later outcome, status-only Try again and Restore draft controls. No call push work; PS-FEAT-CALL-PUSH stays outside 2.2.7. Historical482/483 and S10's historical timeout cause remain as previously recorded.

Skills used: Playwright (existing isolated browser tests; no phone automation). Context: docs/reports/platform-sweep-2026-10/android/context.md in this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-post-lifetime.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release227-final-fold-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release227-client/

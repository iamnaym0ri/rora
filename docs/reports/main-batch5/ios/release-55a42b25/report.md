# iPhone release receipt — MAIN-B5 round 4

Exact combined R4: **`55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3`**, `server/main-batch5-r`.
Task `ios-release`, execution `imac-mvgwg5yi-ddh34`, 2026-10-20.

## Result and authority

R4 was built with the **normal mobile configuration** and installed **once in place** over the authorized round-4 development build. No fixture configuration was used. This is the iPhone delivery receipt; final two-phone reconciliation belongs to the server, and no owner acceptance is claimed.

Inputs were fetched and checked against the exact Git objects: combined source #554, deploy-verified #557 (`b5c3a667-a57f-498e-b9b9-60d49daef52d`), owner backend-live #555, standing availability #548. Four supplied artifact hashes match. R4's entire frontend tree equals reviewed candidate `a422d174` (iMac pass #552); backend/native/admin/shared/infra/association trees equal R3. [Input proof](evidence/inputs.json).

Before building and again before installation the paired iPhone 11/iOS 27.0 was unlocked, Rora foreground and idle, with no active editor or modal. Native screenshot/tree and account/journal inspection were fresh. Both relay gates, `ios-build` and `ios-install`, returned GO. The existing untracked readiness report was preserved. No production, SQL, environment, unrelated checkout or shared-daemon change occurred.

## Build and installed artifact

Clean detached B5 checkout: `/Users/josh/Projects/rora-main-b4/.b5-builds/release-55a42b25`, HEAD exactly R4; no tracked changes after build. Commands: `npm ci`, `npm run build:mobile`, fixture-absence verifier, `cap sync ios`, then Xcode Debug iPhoneOS with the existing release-channel profile. [Build script](evidence/build.sh), [build receipt](evidence/build.json).

- ZIP: `Rora-B5-R4-55a42b25.app.zip`.
- SHA256: **`049c713a25e8d230eb430f46b578ce35756ace35ce8e4b7f646b0d57c264abc1`**.
- Certificate SHA256: **`f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`**, unchanged.
- `com.rorasocial.app`, team `9W8CN9V8NR`, version/build `1.0.0`/`1`; original Associated Domains, notification extension, shared keychain groups and signing retained. `codesign --verify --deep --strict` passed.
- Approved API remains `https://api.rorasocial.com`; origin remains `capacitor://app.rorasocial.com`.
- Before: **160/160** asset hashes matched the known `a422d174` development artifact. No other lane's build was found.
- After: **160/160** installed asset hashes match this R4 app bundle, including its normal entry and CSS. [Manifest](evidence/web-manifest.json), [installed comparison](evidence/after-assets.json).

The packaged normal bundle passes the five-marker fixture check. A separate native-bundle scan confirms no fixture marker, resume class or warning-wrapper class. The actual packaged CSS contains the black dialog, 1px white border, pink icon and focus ring, black/white buttons, and no old modal colours. Every packaged CSS hash also equals the normal mobile build checked during #552. [Bundle proof](evidence/modal-bundle.json).

Two diagnostic details: the initial baseline asset read exceeded the Inspector helper's default total timeout; a fresh read with a longer bounded local timeout passed. The first CSS verifier used a dictionary that overwrote the dialog's main rule with its reduced-motion rule; retaining both rules fixed that verifier. Neither issue changed application source or required a second install.

## Preservation

[Receipt](receipt.json) and [hashed snapshots](evidence/) prove four checkpoints: before build, freshly before install, after install and after observations.

| Check | Before | Preinstall | After | Final |
|---|---:|---:|---:|---:|
| Account | 28 | 28 | 28 | 28 |
| Drafts | 30 | 30 | 30 | 30 |
| Existing failed actions | 3 | 3 | 3 | 3 |
| Mutation rows | 0 | 0 | 0 | 0 |
| Authenticated `/rora/main/me` | 200 | 200 | 200 | 200 |

Every original row hash, working-journal hash and durable IndexedDB hash is identical at all checkpoints. Push binding, notification-owner and tap-state hashes also match at every checkpoint. The optional `rora.push.installation.v1` hint is absent in the immediate-after snapshot and is restored with its exact original hash in the final snapshot. The unchanged `pushReconciler.js` removes this hint on session-boundary reset and saves it after successful registration; no agent changed storage or invoked registration. All push hashes match before and finally. [Reconciliation](evidence/push-reconciliation.json). The baseline also equals #552's final state. Working and durable copies agree; no draft expiry or count drop occurred. Journal hash: `f65667464a0f03c3712abd86d0a59a95c3ae26abcc017e58aa73f28bd040c437`. No draft content or credentials were printed or committed.

No uninstall, storage clearing, forced logout, account switch, network-setting change or real social action occurred. No call/DM/social control was opened or tapped. Any navigation used the freshly captured screen/tree and a uniquely resolved, hit-tested Feed target; coordinates were never reused.

## Installed observations and evidence boundaries

The normal installed app was observed through native captures and read-only Web Inspector. Fixture controls and markers are absent; no service layer, resume box, inert background, leftover scroll lock, dialog or keyboard remained. Final screen is **Main Feed**, viewport scale 1. The device lock was released and no temporary fixture or diagnostic field was added.

| IDs | Evidence and disposition |
|---|---|
| B5-4.01.1–.01.3 | Implemented and independently reviewed at #552; all-three-variant native pixel proof carried from the identical frontend. Exact R4's installed assets contain the verified CSS and single-icon implementation. |
| B5-4.02.1–.02.3 | #552 source/browser/native dismissal proof carries unchanged. Exact R4 has no resume/warning code, no leftover layers or locks on the observed screen. No outage was forced on the normal installed release. |
| B5-4.P.1 | Physical dev-build evidence is complete at #552, not relabelled as release-fixture testing. Normal R4 contains no dev fixture; this turn verifies release identity and clean installed UI. |
| B5-4.R.1 | Exact review #552 remains valid; the entire frontend tree matches. |
| B5-4.R.4 | iPhone side verified: exact R4, one in-place install, complete preservation. Server reconciles Android's separate receipt. |
| B5-4.R.5/.R.6 | Verified for this turn: preservation/no live actions; no Verse-lane edit or contact. |

No artificial notice was inserted into R4, no network was disabled, and no unreachable API was configured. The all-three-variant physical appearance/dismissal proof remains [the development review](../review-client-a422d174/report.md), including its non-blocking macOS Option-Tab test-portability note. Source equality and installed byte equality connect that proof to this normal release.

## Remaining work

Server: reconcile both exact-R4 install receipts and publish `final-report-round4.md`. Owner natural recheck remains; all round-3 carried items remain unchanged (timeout cause, #531, O1/H1, live-action/chat-app checks and inherited legal readiness issues). No old requirement was reopened and no owner acceptance is claimed.

VERSE-LANE FILES TOUCHED: none.
VERSE-LANE CONTACT: none; expected B5 dev artifact found; no Verse branch, checkout or session used.

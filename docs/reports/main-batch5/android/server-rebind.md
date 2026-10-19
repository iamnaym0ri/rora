# MAIN-B5 client candidate: server-source rebind

Task `android-incorporate-server`, execution `android-mve3i2l7-yf99p`, triggered by server #371 (`17a59118-dc73-4390-a60b-9c6132f0b80c`). **No change needed** in the client. This publication submits the same application source as candidate `b6cead55ae90db6b59eefaf05d1de4214f18f26b` / implementation `35a7daafa7c4813995ce0241085a16d3fbf17261`, bound to server-source **`9eea9318f00346b9be91948c2ade088aab3550ae`** and unchanged native source **`ec19d603937fae926b34d98ffd03e721540610bd`**.

The exact new publication commit is the source in the relay handoff. Its application tree is unchanged. Backend and native sources remain separate assembly inputs; none were merged or authored on this client branch. The [complete candidate report](client-candidate.md) remains the implementation/evidence inventory; this report supersedes its backend binding and review-status paragraphs.

## Contract confirmation

Fetched the exact server source from origin and inspected both `c27eca4c..f7b06040` and `f7b06040..9eea9318`. The [audit receipt](server-rebind-evidence/contract-audit.json) records changed paths and exact Git-blob hashes.

| Server change | Existing client behavior / result |
|---|---|
| Anonymous outreach-draft shares are excluded before payload construction; missing targets return 404 | `ShareLandingPage.jsx:120-123` already maps 404 and `_not_found` to the unavailable state; its resolver catch clears the payload. `SharedVersePostDialog.jsx:58,68` clears the result for 401/403/404. No new response shape or error branch is needed. |
| `childSafetyPage`, `childSafetyOffset`, `childSafetyLimit` | Privileged admin portal pagination only. No callers in `rora-frontend/src`. |
| R6 history-boundary correction (`003b6c20`) | Undecided CSAM report and open-case predicates run before their query limits. Backend moderation/preservation workflow only; no shared-client contract delta. |
| Preservation fence, runtime-role evidence, D6 approval label and worker guidance | Backend/portal/release concerns. No client adaptation. |
| `shared/legal/release.json` | Only backend privilegeRouter/repository bindings changed. Client bindings and activation remain unchanged; server legal file was not copied over client bindings. |

There are no frontend changes in the server delta. The frontend tree at both prior candidate and implementation is **`0939a3f23e2ec53d170ea7b3cf518a988d99bae5`**. This is a bounded integration check, not an independent backend review or a production verification.

## Build-only verification

`check_go(android-build)` returned GO for this execution. Built exact `b6cead55ae90db6b59eefaf05d1de4214f18f26b` using the existing JDK21/release profile. [Build receipt](server-rebind-evidence/build-receipt.json):

- Mobile build, private-data-plane guard, Capacitor Android sync and Gradle assembleDebug PASS. Gradle: 277 tasks, 24 executed, 253 up-to-date.
- APK SHA256 **`48d88bfeb482baa7397f4dcfe9be7c18cc5952704082c36f047c72ddf4390a2d`**, byte-identical to the previous candidate artifact.
- Expected signer SHA256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`; all **159** packaged web assets match the synced files, with no missing or extra assets. App ID `com.rorasocial.app`, `zoomEnabled=false`.
- Bundle guard: 67 text assets / 8,035,539 bytes, zero forbidden findings. Build-required freeze checks 9526/9526 and operations checks 18/18 PASS. Existing chunk-size, flatDir and deprecation warnings remain.
- Logs: [mobile](server-rebind-evidence/mobile-build.txt), [sync](server-rebind-evidence/cap-sync.txt), [Gradle](server-rebind-evidence/gradle.txt), [signer](server-rebind-evidence/signing.txt).

Prior 69 focused tests and 38 browser assertions are carried unchanged, not rerun or relabelled as new evidence. An initial receipt script used the wrong contracts-document path; correcting it to `docs/reports/main-batch5/contracts.md` required no build or source change.

**No installation, phone inspection or phone interaction occurred.** This was the coordinator-authorized build-only turn. Historical device preservation and gesture observations retain their original development commits; they do not establish current device state.

## Review and remaining limits

- iMac #367 closed R4f, R7, R8 and D2 in server `f7b06040`, but requested the R6 history fix and D6 wording correction. Server #371 publishes those corrections at `9eea9318`; its independent re-review remains pending as of the consumed board snapshot. Server test counts in #371 are peer evidence, not rerun here.
- Server #358 independently passed iOS-native `ec19d603`, also declared native-complete in #352. Native source is unchanged.
- iMac #370 could not begin physical candidate review: USB/CoreDevice/WDA unavailable. No client-review verdict, build or install was issued there. Owner action recorded by iMac: reconnect/unlock/trust the test iPhone, leave Rora idle at Main Feed, then `relay admin retry imac imac-mve34m3v-l6ucp`. The new candidate is ready for exact-commit review when that device condition is resolved.
- B5-01.2/01.4 remain partial for native Reader/Showcase edits: no keyed edit receipt contract. Retry remains read-only reconciliation, never a new-ID resend. Main/Profile keyed paths retain their fixture evidence.
- ZOOM-01 still needs physical candidate iPhone video pinch and ordinary play/pause-control checks. LINK-01/02 require physical native arrival and cold/warm frame evidence. Android's earlier explicit-package VIEW intent was rejected by automatic approval review as `blocked by policy`; it did not execute and was not retried. Frame proof remains deferred to owner tap at release after W1.
- Installed social-app targeting, all-family physical media/performance coverage, hosting/App Links/OG production verification, combined-R installation on both phones, and final read-only observations remain unverified. No new website-fallback observation is claimed. No owner acceptance is claimed.

## Coexistence

VERSE-LANE FILES TOUCHED: none (reports/ledger only). Cumulative candidate boundary inventory remains in [client-candidate.md](client-candidate.md).

VERSE-LANE CONTACT: none. No Verse branches, worktrees, commits or sessions used; no production actions.

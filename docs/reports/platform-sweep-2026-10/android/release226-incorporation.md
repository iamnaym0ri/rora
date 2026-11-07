# Round 2.2.6 — server incorporation and sender correction

Task `android-incorporate-server`, execution `android-mw6cji90-e8zpj`, causation `459f3b61-f8d7-4bf5-a7c3-8c10484e56c1`. Exact source is the containing merge commit on `android/platform-sweep-226`.

## Source and disposition

One non-fast-forward merge of fetched server-source #2147 `5b48bc484d0644c63a2a53b7c316cbc02fcc6a15` into client #2136 `f5ab69d96b0363e3883dd2671e4173d704b094bf`. Owner UI base `4f7304b8084ba61b65ca4c234a328036cd9e31c6` and its commits remain ancestors. Incoming 89-file server delta merged without conflicts; backend, portal, workflow, migration and shared-legal bytes remain the exact server source. No Android-authored edit in another role's territory. The dispatch approves this incorporation; this report does not invent a separate iMac server-review verdict.

A01-A05 remain implemented on source at 992c462c and f5ab69d9. A06 is incorporated. This is a cumulative binding contract-request, not the final client-source. No source/fixture result certifies device behavior, installation, live deployment or owner acceptance.

## Contract compatibility

| Surface | Source consumed | Result and proof |
| --- | --- | --- |
| Incoming calls | `server/contracts/call-incoming-226.json`, `call-incoming-2026-11-07.1`, SHA-256 `23ee2a4bfd5389a85fba0451f7a9afdd200347c2368ae08bb67571361e5e46d2` | Actual IncomingCallIsland reader accepts voice/video fixtures, ignores waiting/unavailable, clears on failed read, keeps the 5-second schedule and obtains names only from the authorized thread response. Fixture proof; no call/network. |
| Create video hint | `useCallController.js` sends optional boolean video outside frozen operation identity | Matches hint-only server contract. Existing/unknown call recovery unchanged. Source proof; previous controller evidence carries. |
| Shared Verse name | `notifications/mainDmIsland.js` uses `verse.name || shared.verseName` | Existing projection consumes S01. No client change; source proof. |
| Pending-deletion visibility | Server suppresses held accounts; profile lookup/friend request answer unavailable/404 | ProfileSection lookup failure clears profile and presents not-found/unavailable. Actual friend callback fixtures for404/403 keep sent state untouched and clear busy. No bypass. |
| Legal corrections | Server r10 catalog/interim notices | Actual CurrentPolicy/UpcomingPolicy fixtures show current deletion/edge notices, upcoming r10 edge notice and retirement of the old deletion correction. Current selection and activation unchanged. |

Calls remain encrypted in transit and not recorded. iMac source2578550de has server review #2145; its native delta is not merged or edited here. Assembly owns combined native source.

## PS-FUNC-WEB-480 / PS-FUNC-API-115 sender facet

At f5ab69d9, search, Overview, Feed packet entry, shared DM post entry and Look Into entry omit the available Verse instance ID/slug from event context while navigation has that identity. This reproduces the missing-identity class described by server115; the historical log does not identify which surface sent its particular request.

The five call sites now pass their existing identity through the existing event context fields. `verseEvents.js` skips optional self-Verse telemetry when neither a positive instance ID nor a slug is available. It invents no instance and retries nothing. Predefined and resolvable self-Verse events retain their behavior. Navigation, presentation and server authority are unchanged.

Proposed480 state: **fixed-unverified** (source/fixture). The old115 ID is linked under supersedes for the sender facet only. **115 is not closed as a whole:** its server500 mapping remains open. Request its typed400 correction with the binding fold under Part6's confirmed-bug rule; server ownership retained.

## S10 read investigation

Server evidence `server/evidence/round-226/s10-http-window.json` reports no iPhone GET/OPTIONS for /verses/feed in its sampled HTTP log; friends reads reaching the service answered200. Absence does not prove a client defect or exclude an upstream/edge interruption.

Source: AestheticPhoneFeed fetchPage issues /verses/feed once a Verse ID exists, fences stale/aborted reads, and clears loading on settled failure. Axios safe reads skip CSRF fetching, have a bounded default timeout, and are not queued behind a mutation. ShareSheetModal loadShareTargets awaits friends-corner, falls back to friends, then reads threads using the same bounded client. Actual callbacks under mocked timeout settle, and Feed accepts explicit retry. These checks cover control flow, not WKWebView transport. No causal defect found; no speculative timeout/polling change. Owner reproduction on the installed release remains open.

## Verification

| Check | Result |
| --- | --- |
| Targeted Node |33/33:17 incorporation,8 legal component,8 call-device; evidence/node.txt |
| Exact f5ab negative control |First15 incorporation checks:6 expected sender failures,9 positive controls; negative-f5ab69d.txt |
| Scoped lint |0 errors/0 warnings:5 product files and3 test files; lint.txt |
| Guarded build:mobile |check_go GO; CP isolation17 files clean, operations18/18, freeze9813/9813. Vite stops at3 legal source hashes,0 modules transformed; build-mobile-profile.txt |
| Initial build attempt |Missing explicit local profile stopped at origin validation after CP checks; build-mobile.txt. Corrected local process used approved release profile com.rorasocial.app1.0.0(2), API api.rorasocial.com, site app.rorasocial.com, link rorasocial.com. No guard bypass. |
| Legal integrity |354/357 bound bytes match; only MainShell.jsx, FeedSection.jsx, verseNav.jsx mismatch. activationAllowed=false. |
| Artifacts/phones |No new buildable app/APK, no assembleDebug on stale assets, no install or phone test. |

Evidence directory: `evidence/release226-incorporation/`. Full A07 unit/browser/lint/mobile/assembleDebug and every required hosted job on exact final source remain pending server fold. Prior device/navigation evidence carries only for unchanged surfaces, not as a current full-suite pass.

## Cumulative request and limits

`legal-binding-request.json` top-level files/current/required and incorporation226 are current. Historical225 sections are provenance. Refresh exactly three mismatching bindings; retain server bindings and legal prerequisites. Unbound MessagesSection/OverviewSection/verseEvents hashes are documentary, not requests to add bindings. BOUND FILES FINAL: yes for current client scope, subject to a newly published contract correction.

Server release limits carry: Cloudflare tool-enable fact UNKNOWN (owner supplies); notice publication depends on it. PhotoDNA/automated NCMEC remain OFF. Future activation/text corrections remain server/owner steps. No proprietary SDK, terms, sample, test hash or evaluation accessed. No Android migration application; imported server migrations are release inputs, not a claim of live schema.

MAIN UI TOUCHED: no visual/control/copy change this turn; Main telemetry at search, Overview, Feed and Messages now carries existing Verse identity. Approved A03/A04 focus work carries from f5ab. SWEEP-SOCIAL ledger delta0; no account/content touched. Skills: none newly applied this turn; prior Playwright evidence carries. No subagents.

Inherited24 dirty/untracked entries remain untouched, including two content-identical tracked tests. No reset/clean/discard, production/environment/user email/phone action, protected-record replay or main/prod-pin push. Intermediate merge uses [skip ci].

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release226-incorporation.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release226-incorporation/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json

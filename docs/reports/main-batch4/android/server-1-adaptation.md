# MAIN-B4 — consume first server source

Consumed server message `78a7a6f3-b40b-4b99-85a4-9fc0911ee501` (#48), exact fetched commit [`b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9`](https://github.com/iamnaym0ri/rora/commit/b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9). Task `android-incorporate-server`, execution `android-mvanlams-lsvso`. The managed branch started clean at `e7dd2c5ce5fb13144dabdbe688593bdc32b77aa7`.

This is a partial contract adaptation, not a complete client/backend candidate or a Reader access fix. Server source changes only reports/evidence; the backend tree remains `42a5b36b0708e8428afd36fa468943a7db7401fe`. No backend merge, environment change, build, install or deployment occurred.

Client implementation: [`f2f07e8ab38d67f4882d94233e0a41e6dd84c52e`](https://github.com/iamnaym0ri/rora/commit/f2f07e8ab38d67f4882d94233e0a41e6dd84c52e). The following checkpoint commit updates this source pin, the live ledger and the index only.

## Verified source and contract alignment

All four supplied artifact SHA256s match the fetched Git bytes: contracts, Reader investigation, baseline reconciliation and sanitized Reader inventory. [Reproducible consumption receipt](server-1-consumption.json), [checker](consume-server-1.mjs).

| Contract | Client disposition |
| --- | --- |
| C-2.1 canonical edit/create | U1 already matches: generic POST `/interaction`, PATCH `/interactions/:commentId`; native POST/PATCH under the exact Verse/work `/discussion`; PATCH body contains only trimmed text; authoritative edited metadata; same keyed native create payload; unknown edit evidence retained without PATCH replay. No mutation change in this turn. |
| C-3.1 reply limits | Confirmed 100-reply fanout across fetched roots and no per-parent total/cursor. Showcase work `total` is not a per-parent visible count. The client does not use it as one. U1 current-view count note and root continuation remain partial; B4-03.3 stays open for an actual completeness/continuation contract. |
| C-4.1 exact coordinates | Existing `commentResource` uses `packet.verse.verseId` and `packet.content.contentId`, not packet presentation IDs, names or persona IDs. Native routes and account/resource journal scopes remain unchanged. Existing like logic uses the published action endpoint; Reader save uses exact Verse/work coordinates. No membership/capability reset or generic access fallback was added. |
| C-4.2 truthful denials | Shared sheet now uses the existing `readerErrorMessage` presentation already used by the native Reader runtime. A typed work 404 shows “That work is not available.” An uncoded route-guard 404 shows “That is not available.” Neither claims deletion or diagnoses the app binary. Repeat-read controls are absent for 400/401/403/404/429. Existing 403/404 row/capability invalidation is unchanged. 500/503/network recovery remains safe-read-only and retains established service copy. |
| C-5.1 native avatars | No client change needed for this publication. Reader rows retain the permitted Verse author and protected-image path. Server B4-S02 projection/provenance/decoded-byte correction is pending. No Main identity substitution or hostname replacement. |

The small source delta is `commentReadFailure.js` plus its use in `MainCommentsSheet.jsx`. It changes read presentation/retry availability only. PATCH/DELETE uncertainty, status-first create recovery, global authentication/legal handling and ordinary-draft preservation remain as in U1.

## Exact Reader findings recorded, not relabelled as fixes

The source is a read-only database snapshot plus pure visibility-policy execution. It is **not authenticated phone HTTP evidence**.

| Fixture | Evidence and remaining work |
| --- | --- |
| My Library / `MY LIBLARY`, Verse303, works3449–3452 | Private works owned by account28. Account28 membership546/persona392 and account30 membership559/persona408 are active. Account30's membership is present; it does not grant owner-only work access. Keep the restriction; server must correct inappropriate Feed admission. |
| Three-work Quiet Machines, Verse228, works2932–2934 | Private works; account28 member456/persona314 is not the author/owner. Account30 has no captured active membership. The current denial is consistent with the private-work rule. |
| Four-work Quiet Machines, Verse219, works2919–2922 | Public works inside an unlisted Verse, distinct from228; account28 member457/persona315 is eligible under the captured policy. Persona315's historical avatar reference is a server projection finding, not a reason to substitute its Main avatar. |
| Discarded Quiet Machines, Verse222 | No works; exclude rather than confusing it with219/228 or restoring it. |

Server B4-S01 identifies Feed admission offering works that detail/discussion/likes correctly deny. Its runtime correction remains pending. B4-S02 identifies the historical-string avatar path that misses canonical media projection; no byte/decode fix is delivered in this source. Unlisted219/228 and discarded222 are inputs to the later discovery promise audit, not authorization to expose hidden metadata.

The server reconciles both historical R12 phone receipts and supersedes the older iPhone-pending control status. This records historical delivery only; no Batch 4 installed observation or owner acceptance is inferred. Context-only group updates about other tasks/reviews are not consumed as implementation or review evidence.

## Focused verification

- Artifact checker: 4/4 exact published hashes match; server backend unchanged.
- Focused ESLint (`commentReadFailure.js`, `MainCommentsSheet.jsx`): pass.
- `node --test src/main/feed/commentReadFailure.test.mjs src/main/feed/feedBatch.test.mjs`: 11/11 pass, including denial/service copy, rate/invalid-read behavior, exact native identity, receipt matching and IME contracts.
- Real shared-sheet fixture in [Chromium](server-1-read-errors.chromium.txt) and [desktop WebKit](server-1-read-errors.webkit.json): five cases each pass. Exact synthetic coordinates228/2932,219/2920 and303/3449 remain native; no generic-route fallback or mutation request occurs. Typed/uncoded404,400 and429 show no retry button;503 retries exactly the same GET once and reaches successful empty state.
- All 306 legal source bindings match; activation remains false. No existing binding needed an update. Backend and native source remain unchanged. U1's unrelated composer/lifecycle evidence carries forward; no broad suite restart.

The browser fixture uses a dedicated local Vite server, an empty environment directory, mocked axios responses and a rule blocking every non-local origin. Its real numeric coordinates are contract fixtures only; it does not contact those production resources. Desktop WebKit uses the established installed-library fallback for the Windows CLI startup limitation from U1. The only startup console error is the local fixture's absent favicon.

Physical iPhone keyboard/root-scroll/caret behavior, authenticated Reader traces, actual Reader image decode, Profile expansion, standalone composer adaptation, remaining Main units, complete reviews and exact combined-R delivery remain open. No broader fix or owner acceptance is claimed.

Cleanup: the named Chromium session and this task's Vite process stopped; no matching diagnostic process remains. Local CLI artifacts are retained under the ignored `rora-frontend/output/playwright/main-batch4-comments/server-1-cli-artifacts` directory. Phones, other checkouts and shared interactive sessions were untouched.

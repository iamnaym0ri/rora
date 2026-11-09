# Round 2.2.8 — contract revision .2 compatibility

Task `android-incorporate-server`, execution `android-mw8juf5i-bb2zu`, causation `afb50d91-f5b6-4831-bb39-ef57edfb07ae` (#2312). Progress checkpoint, not client-source or an independent server verdict.

Fetched exact published server `e76f4696a30adc56173ca382cba89ae12d34dee7` from the remote. Compared its delta from `7aff4fd2d266b57e9ccf953d9ac18d20fe514174` and consumed its contract/fixtures as read-only Git objects. The completed client remains exactly `b18d4d5e005403c67dade7a522470d5b98f129bf`, including the owner497 patch. No product file changed this turn.

## Result

`pexels-as-posts-2026-11-09.2` is compatible with the existing client implementation. Sections 1, 4, 5 and 6 (identity, attribution, feed and client work) are byte-identical. Every pre-existing fixture object is unchanged. The two new objects describe private-account refusal on the legacy seed-event route and recovery of the atomic historical-like carry. The new client already uses ordinary numeric post actions; no seed-event like consumer or new API is needed.

The backend changes concern778 (ordinary privacy/contact checks before a legacy seed-like write) and779 (same-transaction promotion and historical-like carry, migration50). Android has not independently certified their backend/SQL behavior. The iMac review is pending in this turn's single inbox snapshot (#2314 started; no verdict). Part6 A-06/6.5 calls for incorporation after review. This turn therefore does not merge the unreviewed source. The reviewed source containing the final fold can be incorporated once when dispatched.

## Verification

- **SOURCE/FIXTURE:** `node docs/reports/platform-sweep-2026-10/android/evidence/round228/contract2-compatibility.mjs`: eight checks pass. Reads exact Git objects, proves unchanged sections and old fixture objects, executes actual feed/focus normalizers with the new historical-liker fields, and executes both ordinary like callbacks with the published private-403 shape. Both roll back, retain the count and make only one ordinary post request. Historical fields are composed with the unchanged focus fixture; this is client-fixture evidence, not a new server-response or database assertion.
- **SOURCE/FIXTURE:** `node --test rora-frontend/tests/contracts/pexelsAsPosts228.test.mjs`:12/12 pass. Canonical identity, unlike/relike/refusal, legacy resolution, credit, numeric exclusions and actual navigation sheet whitelist remain covered.
- **Carried unchanged:** b18d4d5e full tracked Node result (2817 pass, four existing skips), five isolated Chromium scenarios and tracked lint (zero errors). No new browser, mobile, Android, hosted CI or phone result claimed.
- Contract SHA-256: `9dddfa5a183ea9a36f5e569df9113a7c50efd0ac00a9d92ce02abb41a32672db`.
- Fixture SHA-256: `053a080a758da2a1f407d51accc1f59679e15ff84a0dca206b3b6200604821b8`.
- Client section6 SHA-256: `85440b4f3cf0ab8eef098cf7ce073a5d6a26961bc3da29327c7142eb1b6a592f`.

## Remaining dependency

**PS-FUNC-WEB-499 remains open.** e76f4696 does not contain the final fold requested in #2310. Its four client bindings still equal the old values in `legal-binding-request.json`; required hashes still equal exact b18 client bytes. Frozen `/arms/102/bodyHash` remains `02185f8b2b5de6f1`; requested value is `edc55d0d6ccadd04`. The freeze file is byte-identical to7aff4fd2. Existing request files remain current and unchanged; #2311 already started the server's fold work. No duplicate contract-request.

After the reviewed final fold arrives: fetch and incorporate once, compare all four hashes and the frozen field, then use `check_go(android-build)` for ordinary exact-lock mobile/Android builds and artifact checks. Publish one final client-source with all ten hosted jobs green. The known failing build is not repeated and no guard changed while these exact inputs are absent. This agent-resolvable dependency needs no owner action and is not a blocked handoff.

497/498 remain fixed-unverified pending independent client review and release;499 stays open. PS-3.11/PS-3.26 remain in_progress. No other register state changes or owner acceptance inferred.

MAIN UI TOUCHED: none. BOUND FILES FINAL: yes. Skills used this turn: none; prior Playwright evidence carries. No phone/ADB access, install, production action, migration application, deploy, environment change, email or social action. Forty inherited untracked status rows remain untouched. No reset/clean, other checkout or shared process changes.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round228-contract2-compatibility.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round228/contract2-compatibility.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md

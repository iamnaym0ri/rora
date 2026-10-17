# MAIN-B4 bundled focus and capacity integration (FR2)

2026-10-17. `android-incorporate-server`, execution `android-mvbyxcx5-icm4n`, causation #246 / `b6e583cd-d7a8-4579-8a7f-f39ffe2b950f`. Started clean at `d10164facd90bc9a9453276948ec0f7b3f70d9f6`. Implementation **821e67ac644b876be70801e8999c36e862fa8c03**; the following evidence commit is the new client-candidate. No build, install, phone, production, environment or real social action.

## Shared focus correction: IOS-01-S

Consumed exact iMac #247 **742fe44dfbf6f4d6144a8870ef4cefb913f185cf**, declared ios-complete in #249. Its Main-scoped WKWebView outer-scroll policy belongs to iMac and must be overlaid by assembly. Native scrolling flags do not themselves prevent WebKit focus zoom. Direct editable taps lacked the existing Reply/Edit `focus({preventScroll:true})` path.

`focusMainEditableOnPress` establishes focus synchronously on native iOS before default editable focus. MainCommentsSheet attaches it to the actual composer textarea (including Profile expansion); VerseGenerateFlow attaches it to the inner form. Direct fields use mousedown capture, emitted by a completed tap rather than touchstart/pointerdown on a scroll. Labels use click capture before label activation: the first experiment showed that label mousedown focus is blurred by its default action and followed by an unprotected second focus. Final traces have exactly one focusin for both entry paths.

The helper ignores active, disabled, readonly and non-text controls, nonprimary/cancelled events, and non-iOS platforms. It never cancels events, prevents touch movement, schedules refocus, writes viewport offsets, or changes selection. Default editing/caret placement remains browser-owned. Existing IME, Reply/Edit, modal isolation/dismissal, initial Create focus and inner-form reveal are unchanged. A later user scroll still retires automatic form reveal.

**Implemented and locally tested, not physically closed:** both engines prove event order and preserve browser editing behavior; they cannot prove the iPhone keyboard, range handles or root/caret painting. Recheck direct empty composer taps and Create first/lower/label taps on the next combined R with iMac's native source. R2ccb0ec0's observed root388 and Create214–319 failures remain historical evidence. Earlier passing Edit/reply and initial-caret observations remain separate.

## C-8.3 receipt and live prerequisites

Fetched exact server #246 **aee2b9a5857fe67135b7fce050f37f6d8047a258** and verified all eight supplied artifact hashes. C-8.3 adds no route, payload or schema change. `MESSAGE_ATTACHMENT_RELEASE` remains enabled from FR1 and now carries exactly **`C-8.3/aee2b9a5`**. Limits remain inclusive **50,000,000 bytes/file**, three Main/native DM files (150,000,000 selected bytes), one Hub file (50,000,000), per-file multipart body **51,048,576 bytes**, upload deadline **240,000 ms**. MIME validation, pre-hash rejection, sequential staging, exact-payload journals, status-first recovery and no legacy fallback are unchanged.

**Owner-supplied Cloudflare receipt is satisfied:** Free plan, Network maximum upload size **100 MB / 104,857,600 bytes**, above51,048,576. This is the owner's dashboard reading (standing directive17), not an agent measurement; no further Cloudflare token or action is requested.

Server's real-worker loopback proof covers the50MB boundary, fail-closed provider413, encoded66,666,813-byte request and memory/time budgets. Peak266MiB/one job,486MiB/partially overlapping four; fully aligned estimate about+0.96GiB. It is not proof of Google's undocumented live inline limit or production storage throughput. Preserve its qualifications in the release proposal.

Before combined delivery, the owner/operator still applies **RORA_SCAN_MAX_INLINE_BYTES=50000000** and **RORA_VIDEO_INLINE_MAX_BYTES=50000000**, checks worker headroom and the storage path (at least13.3Mbit/s or the prescribed operator timeout adjustment). Server verifies matching release receipts. Until worker values change, oversized processing remains held; provider failures remain held, never falsely delivered. Source activation is not live-delivery verification. Installed R2ccb0ec0 still has its original closed gate.

## Reader evidence update; no client authority change

C-4.4 traces account30's active membership of My Library303 and works3449–3452 to explicit **rora_posts.visibility='private'**, author28, empty legacy Reader scaffolds. Server provides exact guarded owner-applied SQL to change those four to `followers` (member access), plus rollback. No row changed in this turn; private/draft authority is unchanged. Fresh account30 reads after operator application remain necessary.

Distinct Quiet Machines228, author50, works2932–2934 has the same explicit private scaffold values, with member28 excluded; it is not in the303 SQL. Owner decision/application remains required. Verse219 stays a separate identity. Ledger04.3/.4 now records the exact field/value dependency rather than implying a new client route or blanket private-access change.

## Verification and evidence

- [50 Node checks](focus-capacity-tests.txt) pass: actual release receipt, exact byte/type/count boundaries, pre-hash refusal, Main/native stages, lost responses, capacity refusal, status-first recovery and rollback journals. No production requests.
- [Four runtime files ESLint](focus-capacity-lint.json): zero errors/warnings.
- [Chromium](focus-capacity-final.chromium.json) and [desktop WebKit](focus-capacity-final.webkit.json), using the [tap scenario](focus-capacity-taps.cjs) in the existing browser runner: trusted touch taps with native-platform predicate mocked, one preventScroll focus before focusin, active taps without refocus, actual selection, composition Enter without mutation, Reply/Edit ordinary-draft preservation, close/isolation cleanup; Create direct/label/lower-field taps, multiline input, user scroll retention and root0. Android predicate uses default browser focus with no helper call.
- Initial fixture failures retained in `focus-capacity-first.*.json` (wrong Close locator) and `focus-capacity-second.*.json` (isolated draft intentionally survives platform reload; fixture now replaces it). `focus-capacity-third.*.json` exposed the label's second focusin despite the original insufficient assertion. Added the one-focusin assertion and corrected label timing; final runs pass.
-309 legal bindings verified with repository `assertLegalArtifactIntegrity({verifySources:true})`; only Create/release source hashes refreshed, activationAllowed=false and all other fields/bindings preserved.112 ledger IDs and owner-acceptance cells unchanged. No backend/native/infra/dependency edits.
- Existing FR1 MOV/MP4/placeholder/native staged-recovery evidence carries unchanged. Windows WebKit codec limitations and iPhone MOV/large-file verification remain explicit.

[Verification receipt](focus-capacity-verification.json) pins inputs, native-file/evidence hashes and local evidence. Reproduction reuses `prepare-caret-probe.py`, `prepare-create-probe.py` and `run-comments-browser.mjs`; no new runner. Local Vite4194 uses proxy={} and VITE_MOBILE_BUNDLED=1; fixture-only Capacitor.isNativePlatform/getPlatform select ios or android from the query. All requests are isolated adapters; browser networking blocks non-loopback. The owned Vite and browser sessions stopped. No phone diagnostics were opened.

## Handoff

One new client-candidate integrating server aee2b9a5 and shared finding from iOS742fe44d, retaining FR1 IOS-02/03. iMac independently reviews the exact candidate. Server preserves current backend lineage and overlays native742fe44d at assembly after matching reviews; release proposal carries remaining operator settings/Reader row decisions. New combined-R deployment verification and both installs must check direct focus, MOV preview, large-file picker and account30 access. No owner acceptance or batch completion claimed. A later #247 consumption needs no additional shared change if no new finding is assigned.

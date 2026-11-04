# Release 2.2.5 W04 remaining Verse count consumers

Task android-fix-continue; execution android-mw1l9idg-ibz5u. Exact base and last delivered handoff: 21ca37e9198fa6386af759a5e4bf9d29ef0a08ad (#1936). Source: the commit containing this report, on android/platform-sweep. Criterion: PLATFORM-SWEEP r3, owner walkthrough-225.md pinned 2026-11-03 W04, directive308 and the confirmed-bug rule; walkthrough-2026-11-04.11 (counts unchanged from .4). This is client-work, not the final client-source.

## Outcome and scope

The remaining client W04 canonical-post count consumers now share receipt updates and quiet visible refresh. Aesthetic phone Feed, Explore, Profile and PostFocus; legacy feed/explore/post/watch; and grunge profile, expanded profile and focus all render through the same account-scoped counter store. Existing legacy comment create/edit/delete callbacks update that store. Reader rows use their existing typed work reads and Reader/Showcase discussion boards quietly refresh the existing authorized comment window. Native work IDs, Verse IDs, seed assets and persona IDs never become Main post IDs.

PS-FUNC-WEB-428 remains OPEN because the server's Verse-card/board total gaps, combined release gate, review and physical checks remain. The client consumer work is implemented and fixture-verified. Prior PS431/432/433/434 evidence carries. New PS-FUNC-WEB-435 is proposed fixed-unverified: an actual Aesthetic Feed like succeeded, but authored-post projection rebuilt from stale raw rows and left the displayed heart unliked. Exact-base Chromium reproduces this after one successful write; current source preserves local engagement on the matching entity kind and ID while retaining new content and authority fields.

## Implementation

- `postCountsStore.js`, `versePostCountClient.js`, `VersePostCount.jsx`: one count store per account/session generation. Canonical receipt totals win; zero is valid, null/malformed/wrong-ID totals retain the previous value. Canonical null never falls back to a legacy payload. Legacy root create/delete deltas are used only after the existing success validation and only when no canonical counts field exists; replies, edits, held receipts and failed writes never invent a root count.
- Optional count reads use only visible authorized canonical post IDs, batches at most50, coalescing duplicate readers for5s, a15s timeout and the existing30s visibility/background refresh hook. Per-field mutation versions protect acknowledgments from older reads. Account retirement, unmount/remount, offscreen/inert nodes, duplicate/injected IDs and superseded writes reject late updates. A failed read never repeats a mutation. Counters share only totals; they do not change liked state, saved state, permissions, drafts, media or content. The added inline text wrapper resets inherited generic span styles so existing Verse stat pills keep their layout.
- `AestheticPhoneFeed.jsx` preserves acknowledged engagement through the authored-post projection using entityKind+id. An existing seed and a post with the same numeric ID remain distinct. Existing labels identify the action instead of embedding a stale numeric total; visible count text is current.
- `useLegacyVerseComments.js` validates the existing receipt before notifying counters; transport and response shapes are unchanged. Draft acknowledgment, held-text state and no-resend handling remain.
- Reader tracks visible rows across loaded pages, uses its existing work endpoint with bounded concurrency4, and merges only a validated raw discussion total and existing presence projection. It preserves saved flags, previews, title, draft and authority. Null/missing normalized totals cannot become fabricated zero. Callback tickets and account/runtime ownership reject old results. Native discussion successful changes request this supplementary read.
- `NativeWorkDiscussion.jsx` enables quiet refresh only while the board is open and visible. The shared controller retains drafts, selection, disclosures and mutation state; transient automatic failures stay quiet, while authority denials continue clearing unavailable rows/capabilities. Closed sheets no longer keep an open controller. Reader and Showcase keep their own typed routes.

## Exact inputs

The exact base was fetched over HTTPS and all10 supplied artifacts matched Git-blob SHA256 (inputs.json). Server b802561febbe49b9026e025fbfd468c6e1ec7850 and 1d51dae636d6a45458155d8a45d4c71813ff6eda were fetched; their .10/.11 contract hashes and unchanged counts subtree are in server-inputs.json. No server merge. Inbox was read once, combining1934–1939 including delivery of1936.

For the NEXT W09 chunk, .11 supersedes .9: `lookIntoScope=direct_messages_and_listed_channels`; existing authorized LISTED Hub rows and aggregate counts are available/included, while Reader/Showcase discussion placeholders remain unavailable/excluded. No new discovery, read markers or SQL is implied. W24 capability and W22 policy contracts carry as source fixtures; they are not deployed facts.

## Verification (I/C: source and isolated fixtures)

- 68/68 focused Node tests pass: shared counts, six actual legacy/phone like callbacks, raw Reader signal refresh, projection preservation, legacy comment receipt, comment window/delivery/read-failure/capability suites. No assertion was weakened.
- The same18 actual callback tests against exact base21ca reproduce6 failures and12 positive controls; current18 pass. All6 failures expose null acknowledgment being converted to zero. Baseline source is selected by the existing cpSourceHarness; no checkout reset.
- Chromium14 scenarios exercise actual AestheticPhoneFeed/PostFocus, actual useLegacyVerseComments, and actual NativeWorkDiscussion for Reader/Showcase, with mocked Axios and browser clock. Canonical ACK, null retention, quiet zero, root count, read/write race, inert/offscreen, account retirement, retained draft/liked flag,360px enlarged text,768/1440 and reduced motion pass. No page errors, external requests or live writes. Runtime route wrappers are fixtures; this is not a complete signed-in app or physical-phone proof.
- Separate exact-base browser control: one like ACK leaves base Feed label `Like post, 3 likes` and an unfilled heart; current renders `Unlike post` and a filled heart after one write. Screenshots and browser-baseline-results.json retained.
- ESLint:0 errors,22 warnings. All22 match the exact-base rule/message/path multiset after normalizing embedded line numbers. No product warning suppressed; the local fixture has an explicit component-export annotation. Staged diff check clean.
- `check_go(android-build)` allowed fixture server and final ordinary build. `npm run build` passes CP17, operations18/18 and freeze9813/9813, then exits1 with0 transformed modules at exactly8 coordinated legal hashes.349/357 bindings exact. Seven inherited mismatches plus this turn's AestheticPhonePostFocus.jsx. No ordinary artifact was produced, and release-fixture exclusion is not claimed from an artifact. The dedicated fixture config is serve-only; its gate override and exact-base loader are test-only.
- Current cumulative legal-binding-request.json includes the changed bound hash and all touched/new unbound source hashes. Server final fold remains required; no intermediate refresh requested. BOUND FILES FINAL:no. activationAllowed=false. Exact lock SHA2562105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e. Count and provider-GIF release gates remain false. Three Vercel deployment guards remain false.

## Limits and next action

Finish W09 client badges next using server .11, then W22 viewer/save/owner toggle, W24 share capability, W25/26/27 Aesthetic, C733, R222-A4 and unmounted interactions. Incorporate the reviewed server source and final binding fold before the final buildable client-source. W18 call UI remains last. The separate server request verse-engagement-count-request.json still carries missing/fabricated Verse-card totals; no new request or ID mapping was invented. The Main count endpoint gate waits for reviewed combined source and migration36 under the owner's release grant. Website www direct200JSON hosting correction and final native parity carry.

Implemented: the above client source. Independently reviewed: pending for this exact delta. Installed/physically observed: none this turn. Owner accepted: not claimed. Remaining build/fold/release and physical proof block the final candidate, not this progress handoff.

MAIN UI TOUCHED: approved W04 shared discussion refresh/count seams; no Main layout redesign. Verse count displays retain recipe styling. Confirmed Feed engagement projection bug fixed under the owner rule.

SWEEP-SOCIAL ledger delta:0. No phone access, install, live mutation, upload, production request, environment change, migration, deploy or user email. Browser used synthetic account900001/Verse81/post71/comment81 with generated SVG shapes only. Historical A16 account30/six drafts/zero pending is not a fresh preservation read. Own browser sweep225-verse-counts and Vite5217 closed.16 pre-existing untracked paths preserved; other sessions untouched.

Skills used: Playwright (C:/Users/Joshua/.codex/skills/playwright/SKILL.md), existing CLI and isolated mocked browser scenarios. No phone skill needed. PS-3.11 remains in_progress; PS428 remains open; PS435 proposed fixed-unverified. CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing source commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-verse-counts.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-verse-counts/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json

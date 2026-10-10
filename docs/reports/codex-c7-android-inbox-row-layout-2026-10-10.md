# C7 inbox row footer disposition and successor

**Confirmed usability defect; corrected in source. Exact-successor iMac review and corrected-build physical acceptance remain pending.** This is a separate successor of d3d201fc. That commit, its evidence and its now-published scoped iMac PASS remain preserved.

## Source, publication and installed state

| Item | Identity |
| --- | --- |
| New client source | `41d97a3a574d97d79fa651478e250cd389ee4be3` |
| Frontend tree | `a46d44f2daf7c99c948f6645252a048da7a6ea47` |
| Direct parent | `d3d201fc9491428a049279b655594d383cddbf30` |
| Parent frontend | `91d51f5769f70fef16f43e9c0f19e964a414c1b5` |
| Branch / worktree | `android/c7-inbox-row-layout` / `C:/rw/c7row` |
| Actual Android installation | **pr-13 / revision3** |
| Installed combined R | `1c07b7f12717f69f819e28ba425090dc850ded8e` |
| Installed C | `eeaf3a881d2396bfa2bdd883013bbe9853a83f58` |
| Installed combined frontend | `e4e12200ff5ff5e749cfc0c8106e9944877933b8` |
| Installation receipt publication | `a7cc73ac9340fd74831be67430cfdded5fc95da2` |

Source was pushed before this documentation handoff so iMac can acquire the exact new delta immediately. Later publication commits add documentation/evidence only. There was no device interaction, rollback, repeated R3 install, new APK build or production action. Account30/session/drafts/settings/signing remain in their previously recorded preserved state; this local investigation does not claim a new phone preflight. R3 had completed before the hold, as recorded in the installation report.

## Bounded investigation and representative data

The probe uses the **real MainInboxOverlay and MainInboxItem modules, actual application CSS/fonts, and the mocked Main shell**. Three synthetic v2 rows follow `docs/mobile/main-inbox-v2-contract-2026-10-05.md`, `inboxRows.js` and `inboxEventRegistry.js`:

- Unread mention: authorized actor/target fields, mentions bucket; Mark read and Dismiss.
- Unread direct conversation: conversation identity, exact unreadCount3/countLabel3 and authorized peer; Mark read and Dismiss.
- Actionable Verse invitation: requests bucket, `status:actionable`, proper invite payload/target; Accept, Decline and Dismiss. This exercises the real request actions, not an invented pending status.

Callbacks record intent locally. They do not dispatch network requests or change a shared fixture. The Dismiss callback returns false so the real overlay restores its row after its exit animation, allowing a separate keyboard check. The page blocks unmatched external traffic and all WebSockets. No production send, upload, read-credit mutation, invitation action or account change occurs.

Widths/text conditions were deliberately bounded: **384/100%,384/150%,320/200%,412/150%**, with the same three rows in each. Text-size-adjust is a browser model; actual glyph growth and the application's text-scale marker are checked. These are **not physical Android or iPhone findings**.

Before locator focus or any potentially revealing action, the probe records actual metadata text rectangles, row-body boundaries, button rectangles and nine hit-test points per button. Only vertical list positioning is used to reach a footer; horizontal scrollLeft remains0. Pointer actions use ordinary coordinate clicks. Keyboard actions use Tab navigation from the selected filter, followed by Enter/Space. The actual callbacks identify whether the intended control or the parent row acted.

## Old-source disposition

| Width / text | Metadata readability on exact d3d201fc |
| --- | --- |
| 384 /100% | No measured metadata/action overlap in the three rows |
| 384 /150% | Mention: **MAIN overlaps Mark read**. Invite: **MAIN overlaps Accept**. Direct conversation is clear in this sample |
| 412 /150% | Invite: **MAIN overlaps Accept**; mention/conversation are clear in this sample |
| 320 /200% | Mention: Mentions/Mention/MAIN overlap Mark read, with MAIN also intersecting Dismiss. Conversation: Message/MAIN intersect Mark read/Dismiss. Invite: Requests/Verse invite intersect Accept/Decline; MAIN intersects Decline/Dismiss. MAIN extends outside the row body in all three |

The source-domain/category/event labels paint into action labels and button backgrounds; at320/200% this is visibly unreadable metadata, not just intersecting invisible layout boxes. Valid invitation data reproduces the overlap. The full measurements and screenshots are retained in `old-<width>-<scale>/` and summarized in `comparison.json`.

**Ordinary pointer activation remains reachable in the measured samples:** all button hit-test samples are owned by the intended button and coordinate clicks invoke the expected callbacks. This is therefore not reported as a pointer-blocking failure.

**Keyboard activation is separately broken on the same row, including normal text.** Enter on Mark read, Accept, Decline or Dismiss bubbles into the article's unconditional Enter/Space handler. That handler prevents the default button action and opens the parent row instead. Corrected negative measurements show only `open` callbacks for these key presses, whereas coordinate clicks produce the correct actions. This is `INBOX-ROW-NESTED-KEYBOARD-ACTIVATION`; its diagnosis was relayed through the owner during the investigation.

Disposition: **INBOX-ROW-FOOTER-LARGE-TEXT-STRESS is a confirmed source usability defect in supported phone layouts, not a fixture artifact or a waived pre-existing issue.** Physical confirmation is still not inferred.

## Small correction and exact additional delta

Runtime additions relative to d3d201fc total **16 lines in two files**:

- `rora-frontend/src/main/main.css`:14 lines. Inside the existing phone/mobile-sheet selectors, footer and metadata may wrap; metadata is bounded by100% of available width; row actions can wrap. Existing spacing, labels, action order and right alignment remain. The separate select-action strip is not changed. There is no global overflow or unrelated styling change.
- `rora-frontend/src/main/components/MainInboxItem.jsx`:2 lines. The row's Enter/Space handler returns when the event originated in a nested control. The nested control retains its native activation; the focused article retains its existing Open/selection behavior. No action request, response or cancellation ordering changes.

The CSS applies to shared Android/iOS/phone-width browser inbox sheets under the existing phone breakpoint. The keyboard guard applies wherever MainInboxItem renders, including desktop-width browser. It is not Android-only.

Normal384px mention and conversation footers retain their22px height. The invite footer now uses47.34px instead of30.69px because the metadata/actions reflow onto separate lines. That is an intentional local layout change; normal-size usability passes, but pixel-identical invitation height is not claimed.

Two test files are added: `tests/visual/inbox-row-large-text.spec.ts` and `tests/visual/fixtures/inboxRowFixture.jsx`. The existing filter test, MainInboxOverlay, inbox swipe controller, useMessageScroll and nativeKeyboard are Git-blob-identical to d3d201fc. The reviewed filter repair and earlier scrolling/keyboard/recovery corrections are intact.

## Focused evidence

| Verification | Result |
| --- | --- |
| Corrected old-source diagnostic | 4 expected failed cases,12 representative row variants; identifies real layout and keyboard failures separately |
| Corrected row matrix | **4 PASS /12 row variants**; no measured metadata/action collisions or horizontal text loss; pointer and Enter callbacks match intended controls |
| Keyboard ownership at384px/150% and1280px/100% | **2 PASS**; actual Tab+Enter/Space for all three row types; focused row Open and selection toggling preserved |
| Inherited populated-header/list access and touch gestures | **2 PASS**; taller rows retain last-row title access, section swipe, vertical scrolling and sheet dismissal |
| MainInboxItem ESLint / source diff check | **PASS** |
| Corrected-build physical / exact-successor WebKit | **NOT RUN / PENDING** |

This is **eight unique scoped cases covered PASS**, not a claim that every exploratory invocation was green. No unrelated baseline suite was repeated.

Retained harness corrections:

1. The first diagnostic sampled pointer callbacks before the real220ms dismissal callback and began keyboard navigation while controls were disabled. Its initial geometry remains useful, but its action samples are invalid. The corrected negative probe waits for dismissal settlement and verifies restored state before resetting the recorder; `old-source-check.txt` and `old-*` are the authoritative negative action evidence.
2. A desktop ownership check initially assumed one Tab from All reaches the row. Desktop has Mark all read between those controls. A bounded real-Tab traversal fixes that harness assumption; the focused desktop rerun passes. Its initial log is retained.

The final application runtime is unchanged across the positive runs. Logs, original/fixed screenshots, per-row measurements, callback receipts, source hashes and Git-byte manifest are published beside this report. Browser output directories are local scratch; the retained evidence is self-contained. Local test servers stopped and temporary config was removed.

The checks focus on footer text/actions and their surrounding content access. They do not certify every inbox field, all event types, native assistive technology, production action effects or complete large-text acceptance.

## iMac and server handoff

At the single handoff fetch, iMac published scoped d3 filter PASS at **`3828ebb0e3cda5bc75da1fc6ce748989712c9304`**. That review explicitly leaves this footer disposition to Android. Its receipt is archived here; the unchanged filter PASS carries forward, but it is **not** review of41d97a3a.

Update019 also confirms this desktop WebKit build does not support the supplied text-size-adjust enlargement. Its separate rem model, glyph-growth checks and real keyboard entry are the appropriate supporting review approach. iMac should preserve that distinction for the new fixture; unsupported enlargement setup must not be counted as a product failure or silently bypassed. Actual WKWebView/native font acceptance remains pending.

Server head **`d905a28d2f37b6ccb8b87c5170d65bedcc5a2d7b`** still holds device replacement and awaits reviewed successor inputs for revision4. No new combined R is available at this boundary. The published R3 install receipt stays authoritative for Android; it cannot certify this new CSS/handler.

Next steps:

1. iMac reviews exact source41d97a3a/frontend a46d44f2, carrying the verified d3 filter and unchanged prior fixes; exercise representative footer readability and nested-key/row-key ownership.
2. Server assembles the next combined candidate after matching review, preserving backend corrections, guards and the applicable savedSubmissionsLive test correction; distinguish the actual combined frontend tree from client runtime equivalence.
3. Existing exact-R in-place build/install/preflight authorization continues only when the reviewed combined receipt and source/signer/data/safe-boundary conditions are satisfied. No rollback or repeat R3 installation is needed.
4. Corrected physical reruns: representative activity, unread conversation and request footers at normal/larger text; metadata readable, ordinary action reachability and vertical access; keyboard Enter/Space where available; row Open/selection remains correct. State-changing actions need an owner-authorized disposable fixture/window. Local callback proof is not authorization to accept/decline/dismiss real items now.
5. Retain the existing filter, shared-scroll and Android native-editor physical queue. Photo312/video323 and closed recovery/correlation proofs remain closed. Never replay0947aa67/20dcb1ce.

## Published documents

- `docs/mobile/product-readiness/c7-2026-10-08/android-repair-source.json`
- `docs/reports/codex-c7-inbox-row-layout-2026-10-10-evidence/`
- Preserved prior source/publication: d3d201fc / b3a67d1a on `android/c7-inbox-large-text`.
- Preserved actual Android installation: a7cc73ac, `android-install.json`, and `codex-c7-android-install-r3-2026-10-10.md`.

No production configuration, migration, deployment, account action, upload, test send or collector was performed. Overall beta readiness is not asserted.

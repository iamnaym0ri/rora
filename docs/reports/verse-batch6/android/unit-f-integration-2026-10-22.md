# Unit F client integration reconciliation — 22 October 2026

Candidate product `6416aa4e47820ed51d6bfc86aa70f6529ca07bd0`; prior independently reviewed client `43be6ef3c6d98ee10ac11123b3d631e0105ab8c1`; integrated server `8a35c21636cc57000b6c6449eec06c7c839ed00c`. This is a client source/isolated reconciliation, not production readback, an independent review or owner acceptance. The server's `contracts.md` C6-MAIN / C6-AUTH / C6-ID / C6-OP.1 remain the contract authority.

## Main consumers, in both directions [C/I]

| Boundary | Current implementation and continuity | Focused evidence / limit |
| --- | --- | --- |
| Overview | `OverviewVerseBackground.jsx` resolves authorized banner then own hero with account/Verse/row/source keys; `overviewMedia.js` gives explicit current null identity precedence over stale row metadata. `OverviewSection.jsx` resets on session boundary and rereads cockpit/metadata/activity on lifecycle. Verse changes are observed through existing canonical projections; access loss returns the server's permitted state. No image host replacement, Main avatar substitution or stand-in was added. | `overviewMedia.test.mjs` in the77 passing cases, plus source trace. Backend enforcement/deployment remains server-owned. No fabricated membership or live media mutation. |
| Look Into works | `LookIntoWorkPreview.jsx` resolves `/verses/:verseId/(reader|showcase)/works/:workId` from an explicit coordinate, protects account/generation, aborts stale reads, uses authorized media, and replaces content on definite unavailability. `LookIntoWorkDiscussion.jsx` uses `commentResource(packet)` and the shared controller with `mainSurface:true`; same native work/comment IDs and account-scoped draft ownership. | Work-coordinate, denial/newer-read, return-refresh and native-reply tests in77. No parallel store or speculative matching by title. |
| Look Into conversations | `LookIntoNativeConversation` uses canonical Verse/channel coordinates and the Hub attachment contract; conversation return memory retains loaded pages, cursors and the reading anchor for the exact account/token. Native personas remain separate from Main identity. | Conversation/return tests in77; original native Hub fixtures and independent#718 evidence carry. |
| Feed / Saved / Profile | `RecipePacketCards` and existing shared Reader/Showcase discussion exports remain unchanged in this turn. Main uses existing renderer defaults; Showcase phone-only styles require `.sw.sw-phone`. Saved native resource IDs and Profile comment resources retain their existing canonical mapping. | Linked Main post, Profile resource, native reply and verse identity tests in77. Approved Q5 mute remains in `commentCapabilities`; tested in34. |
| Library / entry / exit | `VersesSection` retains card presentation and Enter/Preview policy. Necessary seam changes preserve Main scroll and supply official name/font entry metadata. `deepLinkReturn` and `restoreElementScroll` bind restoration to the correct live element/account and preserve later user movement. | Catalog/order/title tests in77; deep-link/restore tests in34. New A16 exact-origin returns and independent prior30 Android/32 iPhone returns. No join performed. |
| Creator / Design Studio | Creation-time layout locks and legacy/V1/V2 bindings remain. Source-equal Creator JSX, Studio and Q12 contrast proof carry from#702/#718. Corrected unbound fixtures exercise existing appearance fields, not new options or a synthetic Studio binding. | Prior isolated versioned Apply/fresh-read tests independently passed in#718 (nine Showcase combinations); new unbound two-palette and held-badge A16 checks. No real create/apply. |
| Preview / share / deep links | Canonical `/s/verse`, `/s/verse-post`, `/s/post` and `/s/profile` handling remains. Public Showcase relies on server-resolved canonical share identity or null, not WebView host inference. Member runtime remains distinct from permitted catalog/preview metadata. | Share/operation tests in28; deep-link tests in34; independent#718 signed-out/share/cancel evidence carries unchanged. No real recipient/send. |
| Main upload refusal | Existing `mediaRefusal` and request disposition map Q10's typed definite refusal to the approved copy, preserving partial metadata success and status-first operation semantics. Main chooser defaults are unchanged; Verse-only appearance is opt-in. | Refusal/request tests in34 and prior independent chooser-default regression. Only owner Q10 21 Oct approval applies. |

`node --test` focused suites: **77/77 integration**, **34/34 entry/keyboard/Back/refusal**, **28/28 operation/appearance/share**. Exact test names/output are retained in `evidence/unit-f-candidate/logs/b6-f-{integration,main-seams,node}.txt`. These are useful behavioral and source boundaries, not whole-app end-to-end certification. An operation/recovery success in an isolated test is not a live write receipt.

## Source equality and review carry [C]

`evidence/unit-f-candidate/source-verification.json` contains full tree identities. Since#718 the only product changes are two Hub profile stylesheets, four Command Panel presentation components, Verse Menu CSS and phone Showcase CSS. Main files, Reader runtime/layouts, Creator, Studio, server/shared, Android and iOS projects equal the reviewed source. The final Setup icon delta from physical product61613557 is one presentation component; profile/Showcase physical evidence carries by equality, and Menu receives a new targeted physical pass.

Across the entire B6 branch, approved Main differences remain exactly **owner Q5 21 Oct** (Verse mute on Main comments), **owner Q10 21 Oct** (typed refused-file outcome), and **owner Q12 21 Oct** (Creator foreground contrast). Necessary entry/return and versioned authority seams remain covered by their earlier reports. This turn changes no Main product UI. The stale visual test now uses the official “Aesthetic Verse” label at all six old literal occurrences; assertions remain and12 tests still discover. That historical spec was not rerun as a substitute for current fixtures.

## Gates and limits

- NR-1/C6-NATIVE-01: final independent iPhone review must cover every applicable Verse input and the Aesthetic/live-legacy native scope with contribution `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8`. Android does not author or clear that native contribution. It stays separate for server assembly.
- Server final review/completion, combined R, migration/deploy proposal and owner Backend-live/verification gates remain. The client consumes the approved set20 contracts but does not claim that production has those bytes. Create replay requires a fresh literal `keyedCreateReplay === true`; otherwise recovery stays read-only.
- L13: stored-image position-only editing lacks an API. Position can be adjusted with an upload draft; binary files are not durable serialized drafts and may require intentional reselection after interruption. This is the named serious limitation, not a hidden successful Save.
- Final independent client review and combined-R installations on both phones remain. The Android ordinary candidate development install does not satisfy B6-1.26. No owner acceptance is claimed.

MAIN UI TOUCHED: none this turn; approved Q5/Q10/Q12 carried.
VERSE DIRECTION: D3/D5/D6/D7/D8/D10 reconciled through the above boundaries and correction evidence; prior distinct nine-layout direction carries.
NEW SYSTEM: none.

C:/rw/main-b4/docs/reports/verse-batch6/android/unit-f-integration-2026-10-22.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-f-candidate/

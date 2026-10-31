# Round 2: legacy Verse comments and text review

Execution: android-mvv82x1b-i5cug.a1, android-fix-continue. Base: 2c4060f151abf52bbe8d9770e1fdb7e884bd0348, fetched from origin/android/platform-sweep. Input: #1338 / 6103d752-42d3-47bf-ac28-53b7992a5cc8. Source: this containing commit. One client-work handoff is owed after push and remote verification.

## Outcome and register

PS-SAFE-API-011: the remaining legacy Verse comment create/reply/edit paths are implemented on source and verified in isolated fixtures. Overall011 remains open/fixed-unverified on the server-owned register; PS-3.04 remains in_progress. No independent review, installed behavior, production result or owner acceptance is claimed. No duplicate finding is added to Android findings.json.

Criterion: Apple App Review Guidelines 1.2 and Google Play UGC, pinned 28 Oct 2026; owner triage Part4/011. The consuming contract is held-text-2026-10-30.6 at eeb1531515f5dc205f9dce9e617fa4d8968caf42, independently passed by iMac#1311. This turn does not change the contract.

A 202 hold previously cleared text as though it had published, incremented the parent post count and refreshed without showing review status. Edits closed without a review notice; failed sends could overwrite newer drafts. The exact base components reproduce the hold/count failure in all four local component variants.

## Implementation

- `src/platform/legacyVerseComments.js`: explicit verse_comment scope and create/reply/edit receipts. Validates Verse type/instance, post, parent reply, edited comment, held identity and disposition. Predefined and custom instances cannot alias. Normal routes keep their existing `{ comment }` envelope; arbitrary 202/empty bodies are unknown.
- `src/platform/useLegacyVerseComments.js`: one controller for legacy comment draft/read/write handling. Uses the existing account-scoped durable draft store and own held-text reader. Persists the draft before dispatch; only a matching acknowledgement clears the submitted draft. Retains newer text, reply target and edit draft on refusal, screening outage, malformed/lost ACK and post/account changes. No automatic resend or invented durable normal receipt.
- Own held creates and edits render through existing `HeldComments`, with the fixed community-guidelines link. Full cursor-chain reads restore review state after restart. List disappearance triggers an authorized canonical read; it does not prove publication. Read failures retain review state; access denial clears it. Canonical reads and mutations are fenced against late post/account changes.
- Published rows and counters are updated only following a normal write acknowledgement. Held text is never synthesized as a published comment, and a held edit leaves the canonical comment unchanged. Existing deletion controls/requests remain, with their asynchronous results scoped to the same account/post.

| Component | Wiring at this source | Reach |
|---|---|---|
| AestheticPhonePostFocus.jsx CommentsSheet | controller line1606; review line1714 | Aesthetic phone post comments |
| postFocusBlock.jsx PostFocusCommentsPanel | controller line2258; review line2463 | Existing configured Verse post-focus comment panel |
| aestheticProfileSharedView.jsx PostCommentsDropdown | controller line1043; review line1249 | Shared profile/tablet viewer; used by AestheticProfileExpandedBlock and aestheticTabletViewerBlock |
| AestheticProfileExpandedBlock.jsx local PostCommentsDropdown | controller line3042; review line3186 | Legacy local PostViewerPane chain retained in file; current render uses SharedPostViewerPane. Covered to avoid retaining a second faulty implementation; no claim that this dormant chain is a live route. |

MAIN UI TOUCHED: none. Changed controls belong to Verse comment panels; existing Main-to-Verse entry keeps its owner/runtime. Approved011 review status and draft behavior only; no visual redesign, color change or Main source edit.

## Verification

I (source/fixture): 42 Node tests pass, 0 fail, including16 new receipt/context cases plus existing held.5/.6, paging and screening tests. Command recorded in verification.json; raw result in node-tests.txt.

I (actual-component browser fixture): 114 Chromium assertions pass, 0 page errors, 0 external requests, 0 real API requests. Fake account999 and nonsense canaries only. Four exact-base negative controls reproduce the failure. Current components cover held creates/replies/edits; normal success; refusal/link; unavailable/malformed/lost responses; durable drafts and paged review reads across reload; canonical-only decision refresh; read failure/403; late acknowledgements, refusal and reads; post/account boundaries. The fixture exports local components only through a serve-only Vite plugin, never through product exports or application entrypoints. Existing shared-comment fixtures are byte-identical to the base.

I (lint): 10 changed JS/JSX/test files, 0 errors and17 inherited warnings. Exact-base lint reproduces the same17 (16 existing react-refresh exports in aestheticProfileSharedView, one existing toggleLike dependency warning in postFocusBlock); no new warning. See lint.json.

C: input artifact hashes match all three supplied hashes. Backend/admin/shared/server-report territories equal eeb15315; iOS, findings.json and social-ledger.md unchanged. Three Vercel deployment guards remain false; activationAllowed remains false. Original12 untracked paths preserved. Source/evidence hashes are recorded in verification.json and verified before commit.

P2/D/O: none. No ordinary build, phone, installation, production mutation, environment change or owner acceptance. check_go allowed serve-only local Vite. Fixed-port CLI startup attempts failed without a listening process; the owned programmatic Vite server then served 127.0.0.1:50133. An initial fixture pass caught a local CSRF request bypassing the Axios adapter; it was blocked, and the fixture now supplies the same explicit test CSRF metadata as the existing fixtures. Final isolated run has zero such requests. Owned Vite session15811 and sweep-legacy-comments browser closed; earlier owned setup sessions also closed. No other service was stopped.

The screenshot is desktop Chromium at412x915 and shows the real component's review text. It is not phone geometry, touch, keyboard or accessibility certification; the isolated shell does not establish clipping/layout parity. Final physical review remains required.

## Carry and next action

Grouped context read once: server#1331/bfc406cb reports profile screening contract.7; #1334/ea100253 reports server400 share CSP and025 gating; #1336/51be25f4 reports034 minimized error tracking. These are server-work context, not dispatched consumable source; none was merged or reviewed here. Preserve `/share-card-redirect.js` and its allowlist. No duplicate profile/904 contract request.

This closes the named remaining011 legacy client chunk. Next: consume the exact dispatched server-source with904 and profile.7, then implement the owner-approved mutual-consent parent screens. Continue candidate preparation and the cumulative binding refresh at client-source only. Six cumulative binding mismatches: Auth.jsx, Login.jsx, oauthErrorCopy.js, settingsBlock.jsx, AestheticPhoneSettings.jsx and newly changed AestheticPhonePostFocus.jsx. legal-binding-request.json includes the new hash; all six required hashes match. No intermediate refresh or owner step requested. Four inherited persistence source-pattern failures were retired with reasons in#1314; unchanged evidence carries.

Unkeyed legacy routes cannot recover a normal-write receipt after a lost response. Preserved drafts and explicit uncertain-delivery copy remain; a missing review record or equal canonical text never proves delivery. Independent server contract/security review, iPhone parity, guarded ordinary build, fresh A16 preservation/install and final release proofs remain pending. Migration11 is a server release prerequisite, not an Android schema action.

SWEEP-SOCIAL ledger delta: none. Phone and owner accounts untouched. Skills used: playwright (CLI, actual components, local mocks). No sub-agents.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-legacy-comments.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-legacy-comments/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md

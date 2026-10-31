# Round 2 — Channel Hub text review and recovery

Execution: android-mvv6kd5g-5km5k.a1, android-fix-continue. Base/input: c668d287df2cc9547fbc1fefd22ae487b446fc44, client-work #1326 (3c1cdcb2-a241-4dd4-92e2-f03f71e9b510). Source: this containing commit on android/platform-sweep. Contract: held-text-2026-10-30.6 from merged server eeb1531515f5dc205f9dce9e617fa4d8968caf42; iMac #1311's server verdict carries by identity.

PS-SAFE-API-011 is **partially implemented, still open P0**. This completes the reliable Channel Hub composer's refusal, held acknowledgement and review/recovery facet on source and isolated fixtures. PS-3.04 remains in_progress. No installed, live, independently reviewed or owner-accepted claim. The canonical finding belongs to the server, so Android findings.json is unchanged.

## Before and after

The previous transport parsed every fulfilled send as an ordinary message receipt. A 202 content_held could not satisfy that shape, so the controller presented a retryable failed send. Policy refusals lost the specified message and guidelines link. The action journal kept the original request, but the composer offered no saved-text revision or held-review controls.

The transport now recognizes only an exact held acknowledgement: account-authenticated response, surface, Verse, room, channel, reply target when present, create kind, operation namespace channel_hub:<verseId>, and the original actionKey. A malformed or foreign response remains uncertain. Ordinary created/duplicate receipts and attachment verification retain their contracts. Exact 422/content_refused uses "This message can't be sent" with a fixed local guidelines link opening separately; 503/text_screening_unavailable has distinct outage copy. Raw diagnostics and supplied URLs never become UI copy.

The existing controller, journal and composer session remain the sole send owner:

- Held and uncertain submissions keep the immutable original text/action, separately from the next draft. The held record persists with the action across restart. Newer drafts are never overwritten.
- Review checks use the original scope and operation ID, then the caller's complete paged channel list. Re-entry reads status; there is no timer or automatic send. Server rows are scoped to Verse/room/channel; denied reads clear server rows while retaining the author's local saved text. Other failed/incomplete reads keep the previous list and show an error.
- A known hold cannot be abandoned or resent. A missing record never clears it. Only an explicit missing held record for an ordinary receipted send permits a user-requested retry of the exact original payload/key, within the existing six-attempt/one-day bounds. This is not proof that no ordinary write occurred; its ordinary transactional receipt prevents duplicate writes. No recovery API or failed status read means no retry POST.
- Withdrawal validates the held target and operation before its POST, checks its acknowledgement, then reads the durable .6 outcome. A committed race is shown as sent, never as recalled. Failure stays pending; a later status check recovers a lost answer.
- Released decisions mean sent, without inventing a message row or posting again to recover an ID. The existing headless ChatBlock/realtime/polling owner supplies canonical channel content. Refused, expired, release_failed and cancelled decisions with committed:false preserve the original text and permit explicit revision with a **new** ID. Unknown outcomes remain locked.
- A later HTTP refusal cannot disprove an earlier unknown write. 409 conflicts, outcome_unknown and ambiguous attempts cannot unlock revision. Exact status recovery is required. This class was tightened during the final diff review and has dedicated regression cases.
- Editing a definite non-write copies text into an empty composer before retiring its operation. It cannot replace a newer draft. Attachments are selected again for a revised submission; old staging IDs are never silently attached under a new action.
- Review reads and withdrawal are single-flight, bounded, and retired on account/Verse/room/channel change or unmount. Late results cannot populate another scope. Review-memory scope count is bounded. Existing server authorization/CSRF, native session boundary and attachment paths remain.

The same presentation frame is used by the Channel Hub layouts. New controls use its existing Verse tokens and have 48 CSS-pixel minimum heights; this is a source/CSS fact, not physical touch evidence. Older server holds without a local action are listed read-only; no local operation is invented for them.

## Verification

- **I — 207 Node cases passed, zero failures.** The runner reports 63 outer entries: 26 new hub review cases, 26 shared held/screening cases, and 11 contract scripts containing 155 cases. Covers held/refused/unavailable, lost ACK, restart, exact namespace, final states, withdrawal races, missing/unavailable status, ambiguous later refusals, duplicate clicks, newer draft protection, late identity changes, timeout, denied reads and attachment/controller regressions. `node-tests.txt` records the command output. Three old retry assertions initially lacked the newly required status-read mock; two harnesses now explicitly return "no held record" for their ordinary-send scenarios, keeping all assertions. No test was retired.
- **I — 61 actual-component Chromium assertions passed; zero external or real API requests.** Real transport/controller/session/hook/composer plus the real browser recovery adapter, with isolated local Axios responses. Reloads preserve the pending action and newer draft. Paginated and unkeyed historical rows, refusal links, committed withdrawal, revision/new IDs and channel changes are checked. CSRF and credentials are present on fixture writes. Screenshot fits a 390 CSS-pixel viewport; desktop Chromium is not phone evidence.
- **I — exact-base negative controls.** The fixture loads c668d287's transport/controller directly from git. They lose the refusal message/link and treat held fulfilment as a retryable failure, without review controls. This is a component control, not a prior app build.
- **C — 12-file ESLint, zero errors/warnings; diff checks and exact source/evidence hashes.** Backend/admin/shared/legal/server reports equal merged eeb15315; iOS is unchanged. Input artifacts checked against the supplied hashes. Vercel guards remain disabled and activationAllowed=false. Original twelve untracked entries preserved.
- check_go(android-build) returned go=true before the local serve-only Vite fixture. No ordinary build, APK/AAB, install, deploy, production call, migration or environment change. Owned sweep-hub browser and Vite4239 sessions are closed before handoff.
- Skills: playwright, C:/Users/Joshua/.codex/skills/playwright/SKILL.md. **P2/D/O: none.** Source/fixture verification cannot establish installed behavior, live backend behavior or owner acceptance.

## Limits and next work

MAIN UI TOUCHED: **none**. Only Channel Hub composer/recovery code and its scoped style changed. SWEEP-SOCIAL ledger delta: **none**. A16 untouched; historical preservation carries with no fresh observation claim. No other role's files changed.

Five cumulative legal-binding mismatches remain (Auth.jsx, Login.jsx, oauthErrorCopy.js, settingsBlock.jsx, AestheticPhoneSettings.jsx); this chunk introduces none. legal-binding-request.json is kept for the client-source candidate, with no intermediate refresh request. The ordinary build and both phones' physical checks remain outstanding.

Next: remaining 011 MainLookInto/VerseDM and legacy comments. The prior profile-screening-followup.json remains with the server; no additional request is posted. Server-work #1318/#1322/#1324 supplies 904 context, including the .3 parent-control changes; it is not merged or treated as a dispatched server-source. Build 904 after remaining011 and the exact consumable server contract. Then the cumulative candidate, binding refresh, guarded ordinary build, A16 proof, client-contract and iPhone parity reviews. No owner action is required for this checkpoint.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ this containing commit.

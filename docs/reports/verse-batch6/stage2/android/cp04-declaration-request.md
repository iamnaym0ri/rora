# CP-04 declaration preflight and design-gate corrections

26 October 2026. Task `android-after-parity`, execution `android-mvp0m8va-z9zmy`, causation iMac #873 / `ea59c742-d51a-4ed6-a1af-245ae8f0472f`.

**Implemented and fixture-tested: the approved gate corrections and the unavailable-grants consumer. CP-04's full people/governance family is not implemented or installed. This publication requests the remaining server declarations first, as directed; it is not a client-round.** No owner action is needed. The server supplies the missing source, then Android completes the family, gated builds, fresh preservation, A16 in-place install and physical captures in one subsequent client-round.

Client base: `cc688ebc8c7c3e79c0fe5a8be4549bce8afda64f`. Latest consumable server-source: **`55927c6af32018e247810784ec0489f082b8b906`**, already merged in the base. Backend and shared contracts remain byte-equal to it. Server branch `820c1d95` adds the #872 review only; it is not a newer server-source. Publication commit is identified by the handoff and artifact URLs.

## Inputs and scope

- DESIGN GATE PASSED is supplied by the coordinator's current note / directive133, recording the owner's approval of cc688ebc. This authorizes CP-04 work; it does not accept new CP-04 source or the final batch.
- iMac #873 passes cc688ebc, delta from33f64105; server #872 passes its contract truth. All four dispatched iMac artifacts were fetched and hash-verified at `d755443f6d7c02d1fa145371a399319cab5e1246`. Their unchanged scoped passes carry; no historical phone test was repeated.
- Read the current contracts S2-9 through S2-16, prior CP04-CONTRACT-01, source/register/experience map and coordinator critique. This request is only the unresolved **declaration and stored-manifest portion of CP04-CONTRACT-01 R1/R2**. It does not re-request answered HTTP, rank, history, retry or report-transaction contracts.

## Server request: CP04-DECL-01 (follow-up to #812)

Bind this request to **55927c6af32018e247810784ec0489f082b8b906**. Source inventory is executable in `cp04-preflight-evidence/declarations.mjs`; its JSON records the real compiler plus the actual recipe providers. All three compiled examples are valid, but eight navigation/declaration gaps remain. That is a source finding, not a functional pass.

| Required server change | Exact scope and existing contract | Client work after that source |
| --- | --- | --- |
| Apply the prepared Showcase moderation declaration | `gallery_showcase.showcase_wall.commandPanelCapabilities.moderation = true`; take only this CP-04 portion of the S2-12 prepared CP-07 patch. O1/O2; LG-S-mod-07, LG-R-mod-06, LG-ALL-mod-08. | Both recipes get the shared staff Reports task, using `MODERATION_REVIEW` for reads and review+resolve for decisions. Reader already declares moderation=true but has no staff queue command. This provider/host work belongs to Android. |
| Supply Reader and Showcase invite declarations | O3; LG-ALL-members-11. Reuse the existing create/list surfaces and exact `comms:invite` / `access:invite-links` identities in Members, gated by `verse.access.manage`. Existing POST/GET `/verses/:id/invites` and DELETE `/verses/:id/invites/id/:inviteId`; no new endpoint. Do not activate rooms/chat or widen grant-management authority merely to expose invites. | Android adds those recipe-provider commands plus the existing `comms:invite-people` unified-share companion and capability-gates the directory affordance. Creation stays distinct from delivery; one-time tokens never enter telemetry. |
| Supply the Showcase member-report declaration | O1; LG-ALL-mod-01, LG-ALL-members-10, LG-S-mod-07. Proposed stable ID `showcase:report-wall`, `OPEN_REPORT_TARGET_SHEET`, `{target_type:'verse', contextLabel:'this wall'}`; reuse existing `reportSurface`/POST intake. Reader retains `reader:report-archive`. | Android restores member access to the report task separately from staff queue access. Native comments remain outside this queue. Work, persona and resource target identities keep the published matrix. |
| Specify propagation to existing stored manifests | C6-S2-DECL says source catalog changes reach new/recompiled payloads only. Both current Reader and Showcase declare `communication:false`; Showcase also declares `moderation:false`. Publish a bounded projection/adaptation contract for these owner-approved controls, or name the precise stored-payload recompile step for the release proposal. Preserve identities, layout/configuration and private-data authority. No production action through the relay. | Android consumes the published projection. It will not ignore a false capability or silently replace a stored manifest. Existing-verse reachability remains unproved until the chosen path is supplied and tested. |

The server owns declaration validation and any resulting command-freeze delta. **The current client freeze is still9603/9603; no regeneration or bypass was performed and no speculative freeze entries are requested.** Return one server-source with the CP-04 declaration subset, stored-manifest disposition and realistic new/existing-verse fixture. Do not ship the unrelated CP-07 wall/room changes simply to answer this request. Android's remaining providers and page composition will be checked against that exact source; any resulting concrete client freeze delta is batched with the family implementation.

The missing APIs are not invented: the HTTP contracts already exist. The missing declaration input prevents truthful full-family exposure under the fail-closed registry. Independent roster/member/roles work remains available to Android; this is a bounded handoff at the requested contract boundary, not an owner blocker or a claim that all CP-04 work depends on these flags.

## Changes made

| Finding / canonical mapping | Change and proposed state | Evidence / limit |
| --- | --- | --- |
| CP04-GRANTS-UNAVAILABLE-01; LG-C-members-12, UX-C-members-01 | `channel_grants_available:false` renders "Channel access couldn’t be loaded. Current access is unknown." Requests remain usable; the grant list never falls back to "No individual channel grants." A capped list names its limit. Exact withdrawal recovery still runs when the list is unavailable. **Source-fixed for this consumer only**. | I: cold read, inconsistent old/empty array, known empty, capped list, exactGET after failed list, exact503 stays unknown, malformed read and non-owner. Browser mounts actual ChannelAccessPage. Full O9 page/entry work remains. |
| RC-CC6-01; LG-C-mod-02/03, UX-ALL-RCPT-01 | `sendReportChange` passes ownerId through both returned-response and thrown-error paths. Prototype immediate decision, recovery and final conflict title receive the same rawPayload ownerId. **Source-fixed**. | I: both409 paths use "the owner", onePATCH, ownerId absent from request body. Browser synthetic owner-conflict preserves loaded target context and finished state. Production ModerationReportsPage attribution was already correct and carries. |
| C5; UX-ALL-shared-01, UX-ALL-members-05 | Prototype leave guard now uses the existing MobileBottomSheet with Verse colours, dimmed page, primary Keep editing and quieter Discard changes. Reusable `CommandLeaveSheet` is supplied for the family. **Source-fixed at prototype scope**. | I: three schemes×normal/200%: sheet bottom832, width384, focus inside, outer0, keep/Escape retain HelperX, discard returns Overview,0writes. No new navigation/scroll/inset mechanism. Production member editor adoption and physical proof remain. |
| Sep consistency; LG-ALL-DIAG-02 | Health's existing human-date formatter normalizes September to Sep; seconds remain absent. **Source-fixed for this copy delta**. | Executable date check and Showcase Health capture. No metric or health verdict logic changed. |
| C3; CP04-AUTH-ANALYTICS-01 | **Already present on cc688ebc; carried unchanged.** Grant recovery distinguishes before/after a status read and has action spacing. Both Hub stats commands and ChannelActivityPage already use ANALYTICS_VIEW. | Source equality and existing focused tests. No duplicate change or new whole-finding promotion. |
| O1/O2/O3 declaration reachability; LG-R-mod-06, LG-S-mod-07, LG-ALL-members-11, LG-ALL-mod-01/08 | **Reproduced/source-confirmed; open.** Compiler/provider inventory above. | C only; no claim of a new write proof. |

The coordinator owns the canonical register. These are scoped proposals, not whole-row closure. Roster→member pages, grouped role switches, stable-ID editing/removal, owner notes, filtered history, rank presentation, member reporting, queues/target effects and complete invites/access navigation still require the CP-04 implementation and device round. The server's supplied route/disposable-DB proofs remain attributed to their original source.

## Verification and evidence levels

- **I:** new delta baseline on cc688ebc **3/11 pass,8fail**; raw failures retained in `baseline-final.txt` (initial3/10 in `baseline.txt`). After change **11/11**. Full affected Command Panel suite **141/141** (prior130 plus11); no baseline assertion weakened.
- **C/I:** command freeze **9603/9603**, operations contract **18/18**; no frozen file edited. ESLint **0errors,2inherited fixture Fast Refresh warnings**. The schema inventory compiles source only and records unresolved gaps explicitly.
- **I:** Playwright CLI isolated Chromium at384×832: **11captures**,0pageerrors,0externalrequests. Six leave-sheet journeys, three actual access-page states, one owner409, one Health date. Script/JSON/capture hashes committed. Browser rendering and CSS200% are not touch, OS text scaling, persistence or physical-device evidence.
- **C:** four input hashes match; changed product files have no existing legal bindings; `activationAllowed=false`; Main/native/backend/shared contracts unchanged. Legal/source receipt is `inputs-and-legal.json`.
- **P2:** none new. Prior cc688ebc iPhone#873 and A16#869 scoped evidence carries only for unchanged behaviour.
- **D:** none new; no database access or migration. **O:** supplied coordinator-recorded design gate for the prior source only; no new owner acceptance.

`check_go(android-build)` returned go=true before starting the isolated Vite review server. No APK was built or installed, no phone was inspected or touched, no production access occurred. A16 remains on the prior ordinary APK962dbcac by the last recorded receipt; this turn did not freshly verify that device state. Fresh preservation and gated in-place installs are still required for the eventual client-round. Ordinary generated native assets retain the previously documented fixture-output caveat.

## Skills and boundaries

Impeccable **08d5b470** read as text: operate/distill/layout/typeset preserved the accepted shell and task hierarchy; clarify/harden kept unknown distinct from empty and attribution tied to the projected decider; adapt.native/android and craft-floor led to reuse of the existing sheet/focus/dismissal owner. Vercel **063bee94 / rules434b7f91 command.md** informed focus containment and the44px controls. Artifacts: eleven renders, executable unavailable/attribution tests. Playwright local skill used its named CLI session and fresh locators. No kit launcher, installer or hook ran; no native certification is inferred.

**MAIN UI TOUCHED: none.** Q13's existing optional prop is reused, not edited. **VERSE DIRECTION: D3/D4/D12 advance at source/fixture scope** through nested keep/discard behaviour, three retained schemes, normal/large text and worded actions. The Verse eyebrow and centred Command Panel shell remain as directed. Nine inherited untracked groups and two prior private ordinary evidence files are preserved.

Implemented, independently reviewed, installed/observed and owner accepted remain separate: only the source/fixture changes above are newly implemented. Full CP-04, independent successor review, both phone checks and final release are outstanding.

CONTEXT FILE: `docs/batch6/agent-context/android.md` at this publication commit (exact hash in handoff).

C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-declaration-request.md
C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp04-preflight-evidence/
C:/rw/main-b4/docs/batch6/agent-context/android.md

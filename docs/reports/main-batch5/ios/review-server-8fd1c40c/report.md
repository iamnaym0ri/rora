# MAIN-B5 round 2: independent server review of 8fd1c40c

**Verdict: CHANGES REQUIRED.** Two P1 privacy defects remain in the reply/mention notification work that this publication marks implemented. Neither finding depends on the explicitly deferred activity-feed, member-list, external-preview or media-grant work.

- Reviewed source: `8fd1c40ce2f10f7aef517ff36cff9437d9794a62`, `server/main-batch5`, fetched from `github.com/iamnaym0ri/rora` for relay #413.
- Baseline: accepted R `28f1646a64f980bfbb9711d3cdc1727168102e94`. Review task `imac-review-server`, execution `imac-mvfnlrsd-4tbhx`, 2026-10-19.
- Reviewer branch: `ios/main-batch5`, starting at `6a5282e00e3e999ee7dad1f399ee8a0a54f89a49`, initially clean. The server source was archived into the ignored `.b5-builds/review-server-8fd1c40c` directory; it was not merged. No application implementation changed in this review.

## R1 — P1: an anonymous owner's reply and mention still identify the owner

**B5-2.09.2 / U10 / owner C6, C11, C15.** Changed location: [`inboxService.js:759`](https://github.com/iamnaym0ri/rora/blob/8fd1c40ce2f10f7aef517ff36cff9437d9794a62/backend-logic/roraArch/services/inboxService.js#L759), with the same issue at [line 548](https://github.com/iamnaym0ri/rora/blob/8fd1c40ce2f10f7aef517ff36cff9437d9794a62/backend-logic/roraArch/services/inboxService.js#L548).

The new `ownerHiddenFrom` check removes the profile owner from `navTarget` and `focusTarget`. If the **commenting actor is that hidden owner**, however, the event still writes the real `actorId`, `actorUsername`, `actorDisplayName`, picture and handle-bearing message. For replies, these writes are at lines 753–767; mentions do the same at lines 578–599. `inboxConversationService.js:69` rehydrates the actor from that ID, so hiding the destination is insufficient.

**Reproduction:** the isolated public Verse 305 has its profile post off (`audience:self`). Account 30 owns it. POST `/verses/305/comments` as that owner, replying to account 41's comment, succeeds. The resulting event correctly has `navTarget.route = verse_card`, yet still has `actorId = 30`, `actorUsername = user_30`, and a message beginning `@user_30 replied…`. The real inbox filter/presenter also returns `actor_id = 30`. A second fixture proves the same leak when the owner mentions account 43. These are synthetic API requests, captured notification writes and synthetic inbox snapshots, with no real messages or notifications.

**Required correction:** apply the recipient's anonymous-author projection to the whole notification response, including actor identity, text, pictures, navigation, focus and other identifying metadata. Keep the real actor internally where moderation/deduplication requires it, but never send it to this viewer. Recheck on reads so an older event does not reveal the owner after the post audience changes. Preserve ordinary member actors and notifications to viewers who may see the owner.

## R2 — P1: mentions bypass comment access and reveal restricted comment bodies

**B5-2.08.3 / 08.4 / U10, associated B5-2.09.2 notification surface.** Changed call site: [`profileVerseLibraryService.js:542`](https://github.com/iamnaym0ri/rora/blob/8fd1c40ce2f10f7aef517ff36cff9437d9794a62/backend-logic/roraArch/services/profileVerseLibraryService.js#L542); new anonymity gate: [`inboxService.js:548`](https://github.com/iamnaym0ri/rora/blob/8fd1c40ce2f10f7aef517ff36cff9437d9794a62/backend-logic/roraArch/services/inboxService.js#L548).

A permitted commenter can mention any resolved Main username. The notification gate checks actor/recipient blocks and notification preferences, but never the recipient's Verse comment access. `verseOwnerHiddenFrom` only changes the navigation; it does not prevent `previewText` becoming `message` and `bodyPreview`. The inbox's actual event filter (`inboxConversationService.js:16`) handles post references and friend requests, without applying the Verse comment rule.

**Reproduction:** a member submits `PRIVATE COMMENT @user_42` to invite-only Verse 304. Account 42 is a friend of the owner but has never joined: its comments GET returns an empty list/counts only, while its inbox receives the private text. The same failure is reproduced for a non-friend, a first-generation non-member, a public Verse with members-only comments enabled, and a viewer blocked by the Verse owner but not by the commenting member (comments GET 404, inbox still contains text). The final assertions inspect the real inbox filter/presenter's returned events, not only writer arguments.

**Required correction:** authorize each notification recipient against the same card/comment-access facts before including comment text or a comment-bearing notification. Apply equivalent current-access filtering on inbox reads and any push presentation, preserving counts-only semantics and blocks. Do not repair this only in the UI. Add these cases to the API suite with real emitters; the supplied 32-test suite currently mocks them at `mainBatch5R2VerseEngagement.test.mjs:41`.

## Verification and boundaries

| Check | Result |
|---|---|
| Supplied `mainBatch5R2VerseEngagement.test.mjs` | **32/32 pass.** Owner, member, non-member friend, stranger, blocked, left, dormant, banned, anonymous, settings and shelf fixtures. |
| Supplied link-routing + share-access + share-send suites, together with engagement | **4 files, 116/116 pass.** [Full output](evidence/vitest.txt). |
| Added notification boundary probes | **7 fail, 2 controls pass.** Two R1 failures and five R2 failures. Controls retain readable public mentions and suppress an actor/recipient block. [Probe](notification-boundaries.test.mjs), [output](evidence/notification-boundaries.txt). |
| D8 existing six proof assertions | **6/6 pass** against disposable local PostgreSQL, including runtime-role read/write and authenticated denial. [Output](evidence/d8-local-proof.txt). |
| Legal source bindings | All four changed SHA-256 bindings match source; `activationAllowed:false` remains. [Audit](evidence/source-and-native-audit.json). |
| No N+1 in engagement loader | Supplied one-versus-four-Verse query-count test passes. This certifies that loader, not the unfinished privacy surfaces or phone performance. |

The notification probe derives its synthetic tables and API routes from the supplied engagement test, removes the emitter mock, captures only the durable event writer, and calls the real inbox event filter/presenter. Identity/account eligibility is injected for the known active, unblocked fixture actors; no Verse-access filter is mocked away. No notification dispatch or real database is connected. Copy the probe into the reviewed backend's `tests/review8fdNotificationBoundaries.test.mjs` and run it with Vitest to reproduce.

Commands ran with Node 22.23.3 and the existing isolated review dependencies (Vitest 4.1.11; no dependency installation):

```sh
node node_modules/vitest/vitest.mjs run tests/mainBatch5R2VerseEngagement.test.mjs tests/mainBatch5R2LinkRouting.test.mjs tests/mainBatch5ShareAccess.test.mjs tests/mainBatch5ShareSend.test.mjs --reporter=verbose
node node_modules/vitest/vitest.mjs run tests/review8fdNotificationBoundaries.test.mjs --reporter=verbose
node tests/review8fdEngagementSettings.pgproof.mjs
```

D8 SQL SHA-256 is `3f0a503c960d5dc5ff9fb1ce7fab91a9f93d46648e990356983596bd669f03ff`. Docker is absent on this iMac. For independent SQL execution, only the proof's disposable-server import was replaced with the [local adapter](disposable-postgres-adapter.mjs); the six source assertions, migration and rollback were unchanged. The adapter uses an ephemeral loopback-only cluster with the installed embedded PostgreSQL 18.4 package, then stops and removes it. The server's receipt separately covers its PostgreSQL 17.6 Docker helper. This is local schema/runtime-role evidence, not a production application receipt. D8 remains for the operator's combined release proposal, including the required live runtime read after application.

## Links and native forwarding

The actual `vercel.json` rewrite fixtures pass: the reported iPhone `Mobile/15E148 TikTok/47.1.0` and other mobile in-app UAs take the website path; explicit crawler tokens still get metadata, and `rora_web=1` avoids the crawler proxy. AASA is unchanged: it excludes that web copy before matching `/s/*`. The deployed-site fix and owner cold/warm chat-app taps remain unverified until release; these fixtures do not prove installed-app behavior.

The bounded content handoff is distinct from OAuth: `roratrial://link/s/{post|verse-post|verse|profile}/<id>`. No native iOS change is required for forwarding:

- `rora-frontend/ios/App/App/Info.plist:6` registers `roratrial` without limiting its host to OAuth.
- `SceneDelegate.swift:8` forwards cold connection options and line 18 forwards warm URL contexts to Capacitor's `SceneDelegateProxy`.
- The pinned Capacitor proxy retains the URL, forwards cold options once the view appears, and emits `.capacitorOpenURL`. AppPlugin emits `appUrlOpen` with `retainUntilConsumed:true` and exposes `getLaunchUrl`.
- `src/platform/nativeLinkOwner.js:38` subscribes before reading the launch URL. Thus the unchanged native path delivers this URL to shared JavaScript. The accepted shared parser currently rejects the new scheme/host shape; Android owns adding the bounded parser, `/s/verse` dispatch and landing-page handoff already described in the server contract.

The inspected installed build dependencies match the reviewed lockfile; versions and unchanged native/shared-forwarder files are recorded in the audit. This is source confirmation only. No phone was used, no native code was changed, and no new physical cold/warm claim is made.

## Scope left for the next bounded review

Carry the server's explicitly incomplete work forward: Friends Activity, Verse Activity, preview member/founder/owner-badge lists, anonymous-picture upload/moderation, website sign-up continuity, verse link resolution, generated previews and G1/G2 privacy, and message-bound media bytes. Review those against `8fd1c40c..next`, together with R1/R2 corrections. The card/comment rules, share-card rebuilding, shared-message packet authorization, shelf delta and D8 were inspected here; the review does not declare server-complete.

The source excludes banned users from comment writes despite the owner's broad “ever joined” wording. This is the server's explicitly recorded moderation interpretation, retained as a product clarification, not silently treated as owner acceptance. No unrelated moderation changes are requested by this review.

**Preservation:** no phone access, build, install, live social action, production SQL, environment change or deploy. Application source unchanged on the reviewer branch. Only this report, its fixture/evidence and the iMac index entry are committed.

VERSE-LANE FILES TOUCHED: none (review and report only).

VERSE-LANE CONTACT: reviewed server source declares minimal B5 changes to `backend-logic/verseArch/verseModel.js` (B5-2.10 shelves) and `backend-logic/verseArch/verseService.js` (B5-2.09.2 preview author; B5-2.10 section validation). The same Main setting still needs the Verse owner-settings entry point. No Verse-lane branch or worktree was used; no new external-lane activity observed.

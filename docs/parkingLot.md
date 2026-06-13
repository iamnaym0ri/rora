```txt id="phase7b_invite_join_closure"
# RORA SELF-VERSE MVP REPAIR
# PHASE 7B EXECUTION BRIEF
# Channel Hub Invite Accept / Join Closure
# Executor: Claude Code / Claude Opus 4.8

You are the only executor for this scoped closure task.

This is not a new platform phase.

This is a targeted Phase 7 closure pass to resolve the only remaining Channel Hub reference certification gap:

  invite accept / join
  new member membership creation
  new member subaccount creation
  post-join instance identity
  post-join route safety
  post-join connected regression checks

Phase 7 certified Channel Hub for:

  canonical identity
  invite creation
  controlled message send
  message stamping
  message read/fetch
  two-instance traffic separation
  analytics non-zero proof
  owner overview non-zero proof
  moderation target resolution
  read marker behavior
  route safety
  mocked desktop/tablet/mobile certification
  all prior contracts

Phase 7 stayed YELLOW only because invite accept/join and new member/subaccount creation were not executed without a controlled non-owner member fixture.

Your job is to close that gap.

Do not rebuild Channel Hub.

Do not build a new recipe.

Do not refactor Main.

Do not change events/activity unless the invite accept path proves a precise bug.

Do not change analytics/support unless the join path proves a precise bug.

Do not mutate production casually.

Do not perform schema migration.

Do not delete real user data.

This task should end with one of:

  GREEN:
    invite accept/join closure passes;
    Channel Hub repair runway can be declared COMPLETE.

  YELLOW:
    fixture or permission issue still blocks proof;
    no product failure proven.

  RED:
    invite accept/join path fails due product/runtime identity bug.

If a runtime bug is discovered, repair only that bug if it is small and clearly inside invite accept/join identity scope.

If the fix requires schema migration, live data backfill, destructive cleanup, or identity persistence redesign:
  stop;
  document;
  escalate to Fable.

---

# 0. EXECUTOR ASSIGNMENT

Executor:
  Claude Code / Claude Opus 4.8

Why:
  This is a narrow identity-sensitive runtime closure task.
  It touches invite accept, membership creation, subaccount creation, and self-verse instance routing.
  The issue is not broad certification anymore; Codex already performed Phase 7 certification.
  This closure requires careful surgical inspection if the accept/join flow fails.

Why not Codex:
  Codex already ran the broad certification.
  This is now a targeted gap closure and possible surgical runtime fix.

Why not Fable:
  Fable is only required if the repair needs:
    schema migration;
    live data backfill;
    destructive cleanup;
    membership/subaccount persistence redesign;
    identity model changes;
    unclear rollback safety.

Current expectation:
  This should be an Opus-level targeted repair/test, not a Fable-level architecture incident.

---

# 1. TASK TYPE

Task type:
  Scoped Phase 7 closure / targeted repair / certification rerun.

Primary objective:
  Prove that a controlled non-owner user can accept a Channel Hub invite and become a valid member of the exact target self-verse instance.

Target:
  Channel Hub verse 151 / slug chatc

Comparison instance:
  Channel Hub verse 152 / slug myv

Required final state:
  Channel Hub repair runway COMPLETE if closure passes.

---

# 2. REQUIRED PRIOR CONTEXT

Before modifying code or running apply mode, read:

docs/reports/self-verse-mvp-repair/phase-07-channel-hub-reference-certification-report.md

docs/reports/self-verse-mvp-repair/phase-06-telemetry-support-truth-report.md

docs/reports/self-verse-mvp-repair/phase-05-look-into-capability-instance-report.md

docs/reports/self-verse-mvp-repair/phase-04-events-activity-instance-report.md

docs/reports/self-verse-mvp-repair/phase-03-main-instance-native-report.md

docs/reports/self-verse-mvp-repair/phase-02-channel-hub-e2e-proof-report.md

docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md

docs/reports/self-verse-mvp-repair/phase-01-instance-reference-contract.md

docs/reports/self-verse-mvp-repair/phase-00b-identity-data-repair-report.md

docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md

scripts/probes/channelHubE2EProof.mjs

scripts/audits/channelHubReferenceCertification.mjs

scripts/audits/selfVerseInstanceRefContract.mjs

scripts/audits/mainInstanceNativeContract.mjs

scripts/audits/eventInstanceNativeContract.mjs

scripts/audits/lookIntoInstanceNativeContract.mjs

scripts/audits/telemetrySupportTruthContract.mjs

backend-logic/verseArch/shared/verseInstanceRef.js

backend-logic/verseArch/verseService.js

backend-logic/verseArch/verseModel.js

backend-logic/verseArch/verseController.js

backend-logic/verseArch/services/recipeInstanceService.js

backend-logic/roraArch/services/feedInstancePlan.js

backend-logic/roraArch/services/eventInstanceContext.js

backend-logic/roraArch/services/lookIntoInstanceContext.js

backend-logic/roraArch/services/analyticsInstanceContext.js

If any file is missing:
  document the missing path and impact.
  Do not pretend it exists.

---

# 3. KNOWN PHASE 7 STATE

Phase 7 verdict:
  YELLOW

Reason:
  invite accept / join was BLOCKED because no controlled non-owner member fixture was supplied.

Phase 7 already passed:
  canonical instance proof;
  invite creation proof;
  existing owner membership/subaccount proof;
  controlled message send;
  message stamping;
  message fetch/read;
  two-instance traffic separation;
  analytics non-zero proof;
  owner/support overview proof;
  moderation target proof;
  read marker proof;
  route safety;
  mocked desktop/tablet/mobile certification;
  all prior contracts.

Phase 7 created:
  invite id 86;
  controlled message id af09ac20-47ca-4b1f-93ca-ad589c3f895e;
  read marker composite { channel_id:35, user_id:28 }.

Do not delete these rows unless explicitly required and safe.
Do not rely on invite 86 unless it is verified unexpired, unused, and safe.
Prefer creating a fresh invite for this closure run.

Required marker for this closure:
  [phase7b-invite-join-closure]

---

# 4. CONTROLLED MEMBER FIXTURE REQUIREMENT

You must identify or create one controlled non-owner test user.

Requirements:
  user must not be owner user 28;
  user must not already be an active member of target verse 151 if the goal is to prove fresh join;
  user must be safe to use for test membership creation;
  user must be documented by user id only;
  no real user should be used without clear test ownership.

If no controlled non-owner user exists:
  mark YELLOW;
  write exact fixture requirement;
  do not fake success.

If creating a controlled test user is outside available tooling:
  stop;
  mark YELLOW;
  provide fixture creation instructions.

If a controlled user exists but is already a member of verse 151:
  either pick another controlled user;
  or classify proof as "existing member rejoin" and mark invite accept/join PARTIAL, not PASS.

---

# 5. REQUIRED CODE SEARCH / INSPECTION

Search and inspect invite/join paths:

  invite
  invite accept
  acceptInvite
  acceptVerseInvite
  verse_invites
  uses_remaining
  max_uses
  join
  joinVerse
  create membership
  verse_memberships
  verse_sub_accounts
  ensureSubaccount
  selfVerseIdentity
  fetchSubAccountUser
  verseId
  verse_id
  versetype
  aesthetic_club
  membership_id
  subaccount_id
  role
  status
  token
  invite token
  /verse/aesthetic_club
  defaultSurface
  route target
  inbox invite
  invite received

Inspect likely files:

  backend-logic/verseArch/verseController.js
  backend-logic/verseArch/verseService.js
  backend-logic/verseArch/verseModel.js
  backend-logic/verseArch/selfVerse/selfVerseIdentity.js
  backend-logic/verseArch/shared/verseInstanceRef.js
  backend-logic/roraArch/services/eventInstanceContext.js
  backend-logic/roraArch/services/feedInstancePlan.js
  backend-logic/roraArch/services/lookIntoInstanceContext.js
  backend-logic/roraArch/services/analyticsInstanceContext.js
  scripts/probes/channelHubE2EProof.mjs
  scripts/audits/channelHubReferenceCertification.mjs

Frontend inspection only if needed:

  rora-frontend/src/**/Invite*
  rora-frontend/src/pages/ShareLandingPage.jsx
  rora-frontend/src/main/MainShell.jsx
  rora-frontend/src/main/utils/verseInstanceRef.js
  rora-frontend/tests/visual/channel-hub.spec.ts
  rora-frontend/tests/visual/mobile-channel-hub-phase7.spec.ts

---

# 6. REQUIRED REPAIR SCOPE

Allowed repair scope:
  invite accept path;
  join path;
  membership creation for target verse;
  subaccount creation/selection for target verse;
  canonical ref construction after join;
  invite usage count update;
  route/nav payload after accept;
  inbox/invite payload if directly required by accept flow;
  harness support for --accept-invite and --member-user-id;
  tests/contracts for invite/join closure.

Not allowed:
  schema migration;
  broad membership system redesign;
  Main feed changes;
  event system redesign;
  Look Into redesign;
  analytics/support redesign;
  Channel Hub message send changes unless a join-created member must send a test message;
  new recipe work;
  fixture archival;
  deleting old rows;
  changing real user settings.

If a product bug is found:
  repair narrowly.
  document before/after behavior.
  rerun all connected relevant guards.

If repair would exceed this scope:
  stop and escalate.

---

# 7. REQUIRED TEST PLAN

## 7.1 Pre-repair / pre-apply guards

Run:

node scripts/audits/selfVerseInstanceRefContract.mjs

node scripts/audits/mainInstanceNativeContract.mjs

node scripts/audits/eventInstanceNativeContract.mjs

node scripts/audits/lookIntoInstanceNativeContract.mjs

node scripts/audits/telemetrySupportTruthContract.mjs

node scripts/audits/channelHubReferenceCertification.mjs

npm --prefix backend-logic run audit:selfverse:identity

node scripts/probes/channelHubE2EProof.mjs --read-only --json

Expected:
  all contracts PASS;
  identity ok=true;
  mismatch count=0;
  read-only harness runs.

## 7.2 Controlled invite creation

Use fresh invite unless invite 86 is proven safe.

Required:
  create invite for verse 151 / chatc;
  max_uses=1;
  short expiry;
  marker [phase7b-invite-join-closure] if field supports metadata/note;
  capture invite id/token suffix only;
  verify invite resolves to:
    verseId=151;
    slug=chatc;
    templateKey=aesthetic_club;
    recipeKey=channel_hub if available;
    defaultSurface=messages;
    route=/verse/chatc/messages or safe equivalent;
    no /verse/aesthetic_club.

## 7.3 Controlled invite accept / join

Accept invite as controlled non-owner member user.

Required:
  invite accept succeeds;
  invite use count increments or uses_remaining decrements correctly;
  membership exists:
    user_id = controlled member user;
    verse_id = 151;
    status = active;
    role = member or expected non-owner role;

  subaccount exists:
    user_id = controlled member user;
    verse_id = 151;
    active;
    versetype may be aesthetic_club as template compatibility;
    but identity must be verse_id = 151;

  membership.subaccount_id points to that subaccount;
  no membership/subaccount mismatch;
  no user_id + aesthetic_club ambiguity;
  no duplicate active membership/subaccount beyond expected.

## 7.4 Canonical member ref after join

Build canonical ref from new member membership/subaccount.

Required:
  verseId=151;
  slug=chatc;
  templateKey=aesthetic_club;
  recipeKey=channel_hub;
  recipeInstanceId present if available;
  viewer.subaccountId = new member subaccount;
  viewer.membershipId = new member membership;
  route safe;
  no /verse/aesthetic_club.

## 7.5 Joined-list / Main regression

After join, verify member appears in joined-list / membership surfaces.

Required:
  joined-list includes verse 151 as distinct instance;
  key is self:151 or equivalent instance key;
  route is /verse/chatc/messages;
  settings flags do not bleed to verse 152;
  predefined behavior unchanged.

Run Phase 3 contract after this.

## 7.6 Event/inbox regression

If invite accept emits event/inbox activity:

Required:
  event context includes verseId=151 and slug=chatc;
  inbox/action payload includes verseId/slug;
  no /verse/aesthetic_club;
  predefined event behavior unchanged.

Run Phase 4 contract after this.

If no event is emitted:
  classify as NOT_AVAILABLE or not part of current invite accept path.
  Do not fake event rows.

## 7.7 Look Into/capability regression

After member joins, verify capability identity for controlled member if applicable.

Required:
  member can resolve subaccount by userId + verseId;
  missing verseId fails closed;
  no userId + aesthetic_club lookup;
  capability scope v:151;
  no bleed into verse 152.

Run Phase 5 contract after this.

## 7.8 Analytics/support regression

After member joins, verify analytics/support remain clean.

Required:
  identity invariant ok=true;
  owner overview still reports message count from Phase 7 controlled message;
  analytics still messages >= 1;
  member count or membership count reflects new member if overview reports it;
  no read_failed;
  no dependency on verse_chat_messages.verse_id.

Run Phase 6 contract after this.

## 7.9 Optional member message send

If safe and useful, send a second controlled message as the newly joined member.

Marker:
  [phase7b-invite-join-closure]

Required if executed:
  message sender_subaccount_id = new member subaccount;
  room_id=30;
  channel_id=35;
  recipe_instance_id target recipe instance;
  analytics increments accordingly;
  target sees message;
  second instance does not.

If not executed:
  explain why owner Phase 7 message already certified send/stamping and this closure is invite/join-focused.

## 7.10 Two-instance separation after join

Required:
  controlled member joined verse 151 only;
  controlled member is not joined to verse 152 unless explicitly intended;
  target route /verse/chatc/messages;
  second route /verse/myv/messages;
  no cross-instance membership/subaccount bleed.

## 7.11 Final route safety sweep

Search/assert:
  no self-verse route emits /verse/aesthetic_club.

Run:

rg -n "/verse/aesthetic_club" backend-logic scripts rora-frontend/src rora-frontend/tests

Allowed:
  comments;
  tests;
  refusal checks;
  assertions that prevent it.

Not allowed:
  route emitters.

---

# 8. REQUIRED HARNESS COMMAND

Preferred command:

node scripts/probes/channelHubE2EProof.mjs --apply --certify-channel-hub --accept-invite --member-user-id=<CONTROLLED_MEMBER_USER_ID> --content-marker "[phase7b-invite-join-closure]" --json

If the harness does not support all flags:
  update the harness narrowly.
  Do not change product code unless runtime bug is found.

The harness output must include:

{
  mode,
  target,
  controlledMember,
  inviteAcceptProof,
  joinProof,
  createdRows,
  updatedRows,
  membershipProof,
  subaccountProof,
  memberCanonicalRef,
  routeSafetyProof,
  joinedListProof,
  eventInboxProof,
  lookIntoCapabilityProof,
  analyticsSupportProof,
  identityInvariant,
  priorContracts,
  failures,
  warnings,
  cleanupPlan
}

---

# 9. REQUIRED CONTRACT UPDATE OR NEW CONTRACT

Either update:

scripts/audits/channelHubReferenceCertification.mjs

or add:

scripts/audits/channelHubInviteJoinClosureContract.mjs

Preferred:
  add the new focused contract and keep Phase 7 certification contract stable.

Required pure/mock cases:

1. Invite accept payload carries instance identity

Input:
  invite for verse 151/chatc

Expected:
  verseId=151;
  slug=chatc;
  route=/verse/chatc/messages;
  no /verse/aesthetic_club.

2. New member membership/subaccount shape

Input:
  member user 999 joins verse 151

Expected:
  membership.verse_id=151;
  subaccount.verse_id=151;
  membership.subaccount_id=subaccount.id;
  no mismatch.

3. Canonical member ref after join

Expected:
  viewer.subaccountId present;
  viewer.membershipId present;
  route safe;
  recipeKey=channel_hub;
  no /verse/aesthetic_club.

4. Duplicate/ambiguous protection

Input:
  member has multiple aesthetic_club subaccounts

Expected:
  target resolution uses verseId=151;
  does not select by versetype only;
  ambiguous legacy lookup fails closed.

5. Invite use accounting

Expected:
  max_uses=1 invite cannot be accepted twice;
  expired invite rejected;
  consumed invite rejected.

6. Two-instance separation

Input:
  member joins verse 151 only;
  verse 152 exists with same template.

Expected:
  member active in 151;
  not active in 152;
  routes differ;
  no shared aesthetic_club bucket.

7. Connected regression payload

Expected:
  event/inbox/lookInto/analytics payload shapes can carry member verseId/subaccountId;
  no route collapse.

Run:

node --check scripts/audits/channelHubInviteJoinClosureContract.mjs
node scripts/audits/channelHubInviteJoinClosureContract.mjs

---

# 10. REQUIRED POST-REPAIR / POST-APPLY GUARDS

After any code change or apply run, run:

node scripts/audits/channelHubInviteJoinClosureContract.mjs

node scripts/audits/channelHubReferenceCertification.mjs

node scripts/audits/selfVerseInstanceRefContract.mjs

node scripts/audits/mainInstanceNativeContract.mjs

node scripts/audits/eventInstanceNativeContract.mjs

node scripts/audits/lookIntoInstanceNativeContract.mjs

node scripts/audits/telemetrySupportTruthContract.mjs

npm --prefix backend-logic run audit:selfverse:identity

node scripts/probes/channelHubE2EProof.mjs --read-only --json

node scripts/probes/channelHubE2EProof.mjs --apply --certify-channel-hub --accept-invite --member-user-id=<CONTROLLED_MEMBER_USER_ID> --content-marker "[phase7b-invite-join-closure]" --json

Run scoped frontend tests if invite UI or route payload changed:

cd rora-frontend
npx playwright test tests/visual/channel-hub.spec.ts --grep "invite|phase7|member|non-owner|desktop default|tablet default|mobile default"

npx playwright test tests/visual/mobile-channel-hub-phase7.spec.ts

If frontend was untouched and existing Playwright already passed:
  still run the scoped invite/route smoke if practical.
  If skipped, document why.

---

# 11. DATA SAFETY RULES

Allowed:
  controlled invite row;
  controlled membership row for test user;
  controlled subaccount row for test user;
  controlled read marker if needed;
  optional controlled member message with marker;
  harness/test changes;
  narrow product fix if accept/join bug is proven.

Not allowed:
  schema migration;
  historical backfill;
  fixture archival;
  deleting real user content;
  deleting previous phase rows;
  modifying owner user 28 settings unless explicitly required;
  using a real non-test user;
  untagged test writes;
  destructive cleanup outside rows created by this closure.

Every created row must be captured:

  invite id
  invite token suffix only
  membership id
  subaccount id
  optional message id
  optional read marker key
  any inbox/event ids if emitted

Cleanup/quarantine:
  Prefer quarantine with marker.
  If cleanup is performed, only delete rows created by this closure and record exact commands.
  If invite is left active, it must be constrained by max_uses=1 and short expiry.
  If possible, consume or revoke invite after proof.

---

# 12. REQUIRED REPORT

Create:

docs/reports/self-verse-mvp-repair/phase-07b-invite-join-closure-report.md

Update:

docs/reports/self-verse-mvp-repair/README.md

Add row:

| Phase | Name | Report | Executor | Verdict | Review Status | Next Phase Readiness |
|---|---|---|---|---|---|---|

Phase:
  7B

Name:
  Invite / Join Closure

Review Status:
  Pending user/assistant review

Required report structure:

# Phase 7B — Invite / Join Closure Report

## Verdict
GREEN / YELLOW / RED

## Executive Summary

## Scope

## Executor

## Phase 7 Gap Being Closed

## Controlled Member Fixture

## Context Ingested

## Files Inspected

## Files Changed

## Data Safety Mode

## Controlled Apply Plan

## Test Data Created

## Cleanup / Quarantine Plan

## Pre-Closure Guard Results

## Invite Creation Proof

## Invite Accept Proof

## Membership Creation Proof

## Subaccount Creation Proof

## Canonical Member Ref Proof

## Joined List / Main Regression Proof

## Event / Inbox Regression Proof

## Look Into / Capability Regression Proof

## Analytics / Support Regression Proof

## Optional Member Message Proof
Write "Not executed because <reason>" if skipped.

## Two-Instance Separation After Join

## Route Safety Sweep

## Contracts Added / Updated

## Commands Run

## Post-Closure Guard Results

## Identity Invariant Recheck

## Final Channel Hub Certification Verdict

## Final Repair Runway Verdict

## Remaining Notes

## Recommended Next Action

## Appendix A — Invite / Join Closure Contract Output

## Appendix B — Apply Harness JSON

## Appendix C — Created Row IDs

## Appendix D — Identity Probe Output

## Appendix E — Relevant Logs

Every section must be filled.

If a section does not apply, write:

Not applicable because <reason>.

Do not leave blank sections.

---

# 13. STRICT PASS GUARDS

## GREEN

Only mark Phase 7B GREEN if:

  controlled non-owner member fixture exists;
  invite creation passes;
  invite accept passes;
  active membership created or verified for member user + verse 151;
  active subaccount created or verified for member user + verse 151;
  membership.subaccount_id points to the correct subaccount;
  canonical member ref is valid;
  route is /verse/chatc/messages or safe equivalent;
  no /verse/aesthetic_club route emitted;
  no user_id + aesthetic_club lookup is used for self-verse member identity;
  invite use accounting is correct;
  identity invariant remains ok=true and mismatch count 0;
  Phase 1 contract passes;
  Phase 3 contract passes;
  Phase 4 contract passes;
  Phase 5 contract passes;
  Phase 6 contract passes;
  Phase 7 certification contract passes;
  new Phase 7B invite/join contract passes;
  Channel Hub harness apply accept-invite mode passes;
  connected regression surfaces are checked:
    Main/joined-list;
    event/inbox if emitted;
    Look Into/capability;
    analytics/support;
  no unauthorized live mutation occurred;
  created rows are documented;
  cleanup/quarantine plan exists;
  final Channel Hub certification verdict is COMPLETE;
  final repair runway verdict is COMPLETE;
  recommended next action says to begin recipe construction.

## YELLOW

Mark Phase 7B YELLOW if:

  controlled member fixture is still unavailable;
  invite accept cannot be executed due environment/tooling;
  join works but connected regression proof is partial;
  cleanup/quarantine is incomplete;
  fixture user was already a member, making fresh join proof partial;
  final repair runway can proceed only with accepted caveat.

## RED

Mark Phase 7B RED if:

  invite accept fails due product bug;
  membership is not created;
  subaccount is not created;
  membership/subaccount mismatch appears;
  self-verse join resolves by user_id + aesthetic_club;
  route emits /verse/aesthetic_club;
  invite can be consumed twice when max_uses=1;
  member joins wrong verse;
  member appears in verse 152 unexpectedly;
  identity invariant regresses;
  prior contracts fail;
  controlled writes happen without capture;
  live data is mutated outside scope;
  broad out-of-scope repairs were made.

---

# 14. EXPECTED FINAL RESPONSE FROM YOU

Return exactly this summary shape:

Verdict:
  GREEN / YELLOW / RED

Summary:
  <short paragraph>

Files changed:
  <list>

Scripts added/updated:
  <list>

Commands run:
  <list>

Data safety mode:
  controlled apply / read-only / mixed

Controlled member fixture:
  userId=<id>
  status=<fresh/existing/blocked>

Invite creation:
  PASS/FAIL/PARTIAL/BLOCKED

Invite accept:
  PASS/FAIL/PARTIAL/BLOCKED

Membership creation:
  PASS/FAIL/PARTIAL/BLOCKED
  membershipId=<id>

Subaccount creation:
  PASS/FAIL/PARTIAL/BLOCKED
  subaccountId=<id>

Canonical member ref:
  PASS/FAIL/PARTIAL

Joined-list/Main regression:
  PASS/FAIL/PARTIAL

Event/inbox regression:
  PASS/FAIL/PARTIAL/NOT_AVAILABLE

Look Into/capability regression:
  PASS/FAIL/PARTIAL

Analytics/support regression:
  PASS/FAIL/PARTIAL

Optional member message:
  PASS/FAIL/PARTIAL/NOT_EXECUTED

Two-instance separation:
  PASS/FAIL/PARTIAL

Route safety:
  PASS/FAIL/PARTIAL

Identity invariant:
  ok=true/false
  mismatch count=<number>

Phase 1 contract:
  PASS/FAIL

Phase 3 contract:
  PASS/FAIL

Phase 4 contract:
  PASS/FAIL

Phase 5 contract:
  PASS/FAIL

Phase 6 contract:
  PASS/FAIL

Phase 7 contract:
  PASS/FAIL

Phase 7B contract:
  PASS/FAIL

Report path:
  docs/reports/self-verse-mvp-repair/phase-07b-invite-join-closure-report.md

Created rows:
  <list>

Cleanup / quarantine:
  <summary>

Final Channel Hub certification verdict:
  COMPLETE / COMPLETE_WITH_NOTES / INCOMPLETE

Final repair runway verdict:
  COMPLETE / COMPLETE_WITH_NOTES / INCOMPLETE

Recommended next action:
  <one direct instruction>

---

# 15. SUCCESS DEFINITION

Phase 7B succeeds when the only Phase 7 gap is closed:

  a controlled non-owner user accepts a Channel Hub invite;
  the user becomes a valid member of the exact target self-verse instance;
  the user's subaccount is created/selected for verseId 151;
  canonical member identity is valid;
  connected surfaces remain green;
  all previous contracts still pass;
  the identity invariant remains clean.

If Phase 7B is GREEN:
  Channel Hub certification becomes COMPLETE.
  Self-Verse repair runway becomes COMPLETE.
  The next step is recipe construction:
    living_room for hybrid_club.

If Phase 7B is YELLOW:
  decide whether to accept the fixture caveat or create a proper test user.

If Phase 7B is RED:
  repair the invite/join runtime path before recipe construction.

No vague victory laps.

If invite accept/join still cannot prove new member membership + subaccount creation, the repair runway is not fully complete.
```

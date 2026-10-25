# VERSE-B6S2 revision 2: server turn 2 (26 Oct 2026)

Task `server-continue-after-source` after server-source `a18d52ad` (#780). Scope (coordinator note): the server halves of CP-04 (people, roles, reports, access) and CP-06 (activity), plus a proof that the Showcase wall's own image route still serves. Branch `server/verse-b6-s2`; commit: see the handoff (this report's commit).

## 1. What changed

| # | Register ID | Server change | Contract |
|---|---|---|---|
| 1 | **LG-ALL-members-07** | `targetRole` accepts custom role ids at the HTTP schema (`channelHubMemberModerationSchema.js`); the service decides what an id names. Refusals carry `reason` | C6-S2-GOV-ASSIGN |
| 2 | **proposed LG-ALL-members-14** (new, data loss) | Member moderation now reads the target row WITH `metadata`. The RPC replaces the column, so before, every mute, unmute, kick, ban or role change rewrote it from `{}`, and a timeout removed a custom role. The answer keeps its old contract (the keys this action wrote) plus `custom_role`; notes already on the row aren't returned | C6-S2-GOV-ASSIGN |
| 3 | members-07 (part) | Custom roles are honoured where membership is read for authority: member moderation, the reports queue and its analytics/audit routes, telemetry, services, roles, Resource Core (which also never loaded the role definitions). Opt-in `includeMetadata`, so no other reader starts carrying notes | C6-S2-GOV-ASSIGN |
| 4 | **O7** (LG-ALL-members-06) | Rank rule: a moderator (mod, or a custom role with `verse.members.moderate`) can't act on another moderator; only the owner can. `mute` needs an active target | C6-S2-GOV-RANK |
| 5 | S20 (LG-ALL-members-01, UX-ALL-members-01) | `GET …/members`: `restriction: {mutedUntil} \| null` for operators only; members get no key; notes never | C6-S2-GOV-RESTRICTION |
| 6 | **LG-ALL-members-04, -05** | `PUT …/roles`: ids immutable; removing a held role → 409 `ROLE_IN_USE` unless `removeRoleIds` confirms. Confirmed, the id is cleared from its holders, who stay members. A new role can't take an id former holders carry (409 `ROLE_ID_HAS_HOLDERS`); a partial clear is `partially_applied` | C6-S2-GOV-ROLES |
| 7 | **LG-C-mod-02**, LG-R-mod-06, LG-S-mod-07 (data half) | Every report row carries `target_summary`: the persona name in this Verse, a ≤140-character message excerpt (none while held), channel, work title, resource title. Never the reporter | C6-S2-GOV-REPORTS |
| 8 | **O9** (LG-C-members-12, data half) | Documented the canonical approve/deny/cancel tool from the existing routes; no server change needed. A requester can't withdraw (no route); the owner isn't notified (S15) | C6-S2-GOV-ACCESS |
| 9 | **LG-ALL-LOG-02** (S26) | `recipeState` records drift (owner-audit row and `drift_state`) only when it changes (`driftChanged`, order-independent; owner-added rooms aren't drift) | C6-S2-DRIFT |
| 10 | **LG-ALL-LOG-01** | Owner-audit entries carry `activity {kind: authored\|system, action, actor, target, at}`; Rora's bookkeeping (drift, starter seeding, recipe instance created or migrated) is `system` | C6-S2-ACT |
| 11 | S8 (LG-ALL-SETUP-01m) | Fact: `setup_progress` is owner-only; a moderator's `[]` means "not observed" | C6-S2-SETUP-SCOPE |

**O1/O2/O3 (catalog).** The report and invite APIs are recipe-agnostic already. Reader and Showcase can file, list and decide reports and create invites today, so they need no server authority change. What changes is the manifest's declared sections (Showcase `moderation:false`; Reader has no queue page; the "+ Invite" row). Those flags change the compiled manifests the client freeze reads. Existing Verses carry stored manifests (S1, live), so a catalog flip alone wouldn't reach them. They go with android's CP-04 client round, as one batched freeze reconciliation bound to this server-source. **Not done this turn, by design.**

## 2. Proofs

| Proof | Kind | After | Base `a18d52ad` |
|---|---|---|---|
| `tests/verseB6S2Governance.test.mjs`: the real moderation handler, members handler, roles router and moderation router over in-memory tables; the db double honours column lists (PostgREST behaviour) so the missing-metadata defect reproduces | I | **50/50** (42 behaviour + 8 fixtures) | 10/42 behaviour cases pass on base: only the controls |
| `tests/verseB6S2ShowcaseWallImage.test.mjs`: the real Showcase router serves a public Work's image to a member (200); the generic `/content` route for the same image answers 404; a Private Work's image is 404 to a member and served to the owner | I | **2/2** | (new) |
| fixtures (9 new): `members.set-role.custom`, `members.refused.unknown-role`, `members.refused.rank`, `members.mute.confirmed`, `members.list.operator`, `roles.refused.in-use`, `roles.removed.confirmed`, `reports.list.owner`, `showcase.work-image.member` | I | stable (byte-compared, clock frozen) | — |

**Why the double honours columns.** The shared `memoryTables` returns whole rows whatever `select` names. With it, the base passed the "keeps the custom role" and "custom role is honoured" cases for the wrong reason. The governance test wraps it so a plain column list returns only those columns, as PostgREST does. The base then fails those cases, as production would have.

## 3. Tests and baseline

Full record: `stage2/evidence/s2-r2-turn2-tests.txt`.
- Whole backend vitest: see the evidence file (final tree vs base `a18d52ad`).
- `channelHubMemberModeration.test.mjs` caught one regression mid-turn: my first version narrowed the moderation answer's `metadata`. The contract was restored (the keys the action wrote); 20/20.
- Related node contracts, identical to base: execution 145/149, Phase 6 39/39, authority 51/51, moderation hardening 23/24, resource moderation 18/26, lifecycle 13/14, reader layout 34/35, R1 129/131, CH security 14/14, recipe helpers 35/35, freeze **9603/9603**.
- Legal: re-bound `verseService.js`, `verseModel.js` and `resources/verseResourceModel.js`. `checkLegalRelease` shows 4 inherited issues, `activationAllowed=false`.

## 4. For android (client)

1. **[members-07, UX-ALL-members-05]** Offer custom roles in "Change role"; send the id. Show `reason` refusals in place.
2. **[members-04/05]**
   - Lock the role id after creation; edit the label instead.
   - On removal, show `holderCount` and confirm; then send `removeRoleIds`.
   - Handle `ROLE_IN_USE`, `ROLE_ID_HAS_HOLDERS`, `ROLE_HOLDERS_UNAVAILABLE` and the partial `outcome`.
3. **[O7, members-06]** Hide timeout and kick on moderators for a non-owner; still handle `403 rank_peer_or_higher`. Show `400 member_not_active` for departed members.
4. **[S20, UX-ALL-members-01/02]** "Restricted" filter and member page: read `restriction.mutedUntil` (operators only). Historical rows stay owner-only.
5. **[LG-C-mod-02, UX-C-moderation-*]** Report cards: render `target_summary` (name, excerpt or "Held for review", channel, title).
6. **[O9, LG-C-members-12]** One access tool: approve, deny or cancel through `PATCH …/accessRequests/:id`. Remove the dismiss-only queue. No "the owner was notified" copy.
7. **[LOG-01/02, UX-ALL-LOGS-01/02]** Activity lists `activity.kind === "authored"`; system entries go to a technical view.
8. **[SETUP-01m]** Hide Setup for moderators, or show it read-only.
9. **Freeze:** the O1/O2/O3 section changes and any copy changes go in one `contract-request` bound to this server-source.

## 5. Proposed register states

| ID | From → proposed |
|---|---|
| LG-ALL-members-07 | reproduced → **source-fixed** (server) |
| proposed LG-ALL-members-14 (metadata rewrite, custom roles not honoured) | new → **source-fixed** |
| LG-ALL-members-04, -05 | reported → **source-fixed** (server half; client locks the id) |
| LG-ALL-members-06 (O7 part) | reported → **source-fixed** (server) |
| LG-ALL-members-01 (restriction projection) | reported → **source-fixed** (server half) |
| LG-C-mod-02 (target summary) | reported → **source-fixed** (server half) |
| LG-ALL-LOG-02 | reproduced → **source-fixed** (server half: no repeat rows; classification via C6-S2-ACT) |
| LG-ALL-LOG-01 | reported → **source-fixed** (server half: structured `activity`) |
| LG-C-members-12 | reproduced → contract settled (C6-S2-GOV-ACCESS); client-only |
| LG-ALL-SETUP-01m | reported → contract settled (C6-S2-SETUP-SCOPE); client-only |
| LG-S-res-14 | source-fixed → wall path proven unaffected (fixture) |

## 6. Limits

- **Named limit:** custom roles still don't resolve in resource packs (`resourcePackService.loadContext` passes no role definitions) or in the Hybrid Club recipes' policies. These are outside the three recipes' panel paths.
- No migration this turn; no production read.
- O1/O2/O3 manifest flags wait for android's round (§1).
- S5's description source is still open (CP-06).
- Live facts (S3, S10, W-1, S7) await the owner's O16 bundle (turn 1 §6).

**Skills used** (local kit, Impeccable `08d5b470`, text only):
- *clarify* › "Errors and permissions". Decision: each new refusal says who can act instead ("Ask the owner.", "Confirm removing it; they stay in the Verse as members."). Artifacts: `members.refused.rank.json`, `roles.refused.in-use.json`.
- *harden* › "Test error scenarios" › concurrent operations and permission errors. Decision: role removal refuses when holders can't be read (503) and reports a partial clear as `partially_applied`, never as done. Validated by the governance test.

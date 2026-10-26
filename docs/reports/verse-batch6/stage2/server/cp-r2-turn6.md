# VERSE-B6S2 revision 2: server turn 6 (26 Oct 2026)

Task `server-continue-after-source` after server-source `36899ac8` (#802). Coordinator scope, in order:
1. the remaining route-level write → fresh-read proofs and custom roles in resource packs;
2. LG-S-work-held-01;
3. CP-07 Main integration (B6-2.09–2.11 server halves) with S2-DEL-01/-02;
4. a DRAFT release proposal.

Branch `server/verse-b6-s2`; commit: see the handoff. No production access this turn (O16 is spent).

## 1. Fixed

| ID | What was wrong | Fix | Proof |
|---|---|---|---|
| **LG-S-work-held-01** (W-1) | A Showcase work whose picture waits for review showed its author an empty frame with no reason | The author's own work answers `image: {kind:"unavailable", reason:"media_held", _moderation:{admission, review}}`: the owner view uploads already use, never a child-safety reason. Everyone else is unchanged (`media_unavailable`). A failed admission read claims nothing | I 3 cases + fixture; base fails both author cases |
| **Custom roles in Resource Core writes** (correction of turn 2) | A custom role holding `verse.resources.manage` read as a manager (`viewer.canManage`) but was **refused on every write**. Each write gate re-normalized the context without the role definitions. Turn 2's test checked only the projection | `normalizeContext` carries its role inputs (`ownerUserId`, `customRoleId`, `customRoles`), so normalizing twice gives the same answer | I (create + edit by a curator; base FORBIDDEN); I-PG P7 on Postgres |
| **Custom roles in resource packs** (named limit) | Packs ignored role definitions and the owner id | Packs load them as Resource Core does. They also now refuse an archived Verse (404), as Resource Core does | I 2 cases (base fails) |
| **S2-DEL-02** (B6-2.11) **P1** | `verse_engagement_settings.updated_by` (FK to `rora`, D8, 19 Oct) was never classified, and **the purge's own guard refuses every account purge** when an FK to `rora` is unclassified | Manifest: `verse_engagement_settings.updated_by → anonymise`, as the FK's `ON DELETE SET NULL` intended. The setting stays with the Verse | I-PG D1: the live guard text refuses the old manifest and accepts the fixed one; the purge's own anonymise sets NULL. Live effect consistent with `/health` (`account_deletion` 109 failed of 2,352 runs), **not confirmed** |
| **S2-DEL-01** (B6-2.11) | A deleted member's ids, and the owner's notes about them, stayed in `verse_audit_events.metadata` | **Migration #3** `B6S2_2026-10-26_account_purge_verse_member_records.sql`: one drift-guarded statement in `purge_account_database_v2`. Rows about the member keep the event and lose both ids and any note text (`target_erased`). **Sensitive (account deletion), named for the owner.** The note-text erasure is a policy choice the owner confirms | I-PG D2–D4 10/10: applied once, refuses on drift, grants unchanged; scrubs notes and moderation found by user or persona id; leaves others; the rollback restores the definition exactly |
| **Overview after archive/restore** (B6-2.09) | Main's Overview serves a 45-second per-user snapshot; an archive or restore didn't touch it | The lifecycle change drops this replica's snapshots (best effort). Other replicas expire within 45 s | I (base fails) |

## 2. Proven (existing behaviour, no product change)

| Row | Proof | Result |
|---|---|---|
| **Invites** (LG-ALL-members-11, LG-C-recipe-04; O3) | I-PG I1–I5, through the routes' handlers over the repository's protected-tokens migration | Mint → 201 with the link; the row stores only hash + tail (token NULL). The fresh list carries no token or hash. A member is refused 403 with no write. Revoke reads back; a second revoke is idempotent with no write. Another Verse's invite is 404 |
| **Member actions** (LG-ALL-members-06; O7) | I-PG M1–M4, through `moderateChannelHubMember` (the function the route calls) | Timeout → `muted_until` reads back, still active, one audit row. A moderator on a moderator → 403 `rank_peer_or_higher`, no write. Kick reads back. A second kick → 400 `member_not_active`, no write |
| **Resource create** (LG-ALL-res-03) | I-PG P7 | Create → the row and a member's fresh list show it. A member and an undefined role are refused 403 with no write |
| **Main's card surfaces** (B6-2.09/2.10): Library, Look Into, share previews, Feed interactions (`loadVerseCards`) | I, the real loader | A rename shows on the next read. Archived Verses are absent for member and owner; restored ones return. A member who left is no longer active. Invite-only keeps its catalog description for a stranger (to ask to join); a private Verse withholds it |

**Main integration summary.** Every Main surface reads through the uncached card loader except Overview, which lags by at most 45 s, and archive/restore now clears that for this replica.
- Renames on Overview still take up to 45 s: bounded, quiet, no access effect.
- Access is never stale: the server refuses entry to an archived Verse (400, S23) whatever a client shows.
- Account deletion: S2-DEL-01/-02 above.

## 3. Release proposal: draft

`docs/reports/verse-batch6/stage2/release-proposal-stage2.md`. It covers:
- **migrations:** #1 W-2 `4c0c76cf…`, #2 custom role identity `ef15dec2…` (auth, sensitive) and #3 purge `e2fd9245…` (deletion, sensitive), with order, owner-run checks and rollbacks;
- **operator steps:** E1 (remove `DISABLE_PLATFORM_TELEMETRY_WRITERS`) and E2;
- **API changes the owner should know about:** S2-DEL-02 unblocks purges due since 19 Oct, an owner decision;
- **method and rollback:** the deploy method, P0, and rollback (never `446995f5`, `79b56524`, `4d2327da`).

It is a draft, not a `combined-source`.

## 4. Tests and baseline

Full record: `stage2/evidence/s2-r2-turn6-tests.txt`.
- **Whole backend vitest:** **2685/2691**, the same 6 inherited failures (base `36899ac8`: 2662/2668).
- **New I tests:** 5/5 Showcase, 63/63 governance, 5/5 Main integration. The base fails each new fix case.
- **I-PG:**
  - resources 47/47;
  - panel writes 31/31;
  - account purge 10/10 (the base manifest is refused by the live guard).
- **Node contracts** identical to base: packs 56/56 and the rest, Showcase, lifecycle, resources, Phase 6, authority.
- **Freeze** (android `0e53d65d`): **9603/9603**.
- **Legal:** re-bound `accountDeletion.js` and `showcaseRuntimeService.js`; 4 inherited issues; `activationAllowed=false`.

## 5. For android (client)

1. **[LG-S-work-held-01]** On the author's own work, `image.reason === "media_held"`: show "Waiting for a review" (`review.stage` human), "Being checked" (automated) or "Not accepted" (`refused`). Never an empty frame. Fixture `showcase.work-image.held-author.json`.
2. **[custom roles]** No client change. A curator's resource and pack controls now work as their `canManage` already said.

## 6. Proposed register states

| ID | From → proposed |
|---|---|
| LG-S-work-held-01 | reported → **source-fixed** (server half); client copy pending |
| custom roles in Resource Core writes and packs (CP-04 named limit) | → **source-fixed** |
| S2-DEL-02 | open → **source-fixed** (P1; owner decision on the pending purges) |
| S2-DEL-01 | open → **source-fixed** (migration #3, sensitive, not applied) |
| LG-ALL-members-11 / LG-C-recipe-04 invites, LG-ALL-members-06 member actions, LG-ALL-res-03 create | SOURCE-WORKS → **WORKS on the server** (I-PG) |
| B6-2.09 / B6-2.10 server halves | → **verified** for the card surfaces (I); Overview bounded at 45 s, archive/restore invalidated |

## 7. Limits

- **The comments toggle at route level is still not run.** Its owner check goes through Main's card loader, whose default guard loads outreach coordinates, blocks, profile visibility and containment. It is covered at the database level (D8 6/6) and by the card-loader tests.
- **The whole purge isn't executed:** it needs the full account schema. Its guard and anonymise statements run verbatim; migration #3 is a one-statement patch tested in place.
- **S2-DEL-02's live effect** (failed purges since 19 Oct) is inferred, not read. Members purged before #3 keep their rows (no backfill: a row rewrite, sensitive).
- **Renames reach Overview within 45 s** (not invalidated).
- Migrations #1–#3 are not applied. No deploy; no environment change; no production read.

**Skills used** (Impeccable `08d5b470`, local kit, text only):
- *clarify* › "Errors and permissions" (what failed, why, how to recover). Decision: a held work tells its author it is waiting for a review (`media_held` + stage), not an unexplained gap. Nobody else is told anything about someone else's moderation.
- *harden* › "Input Validation & Sanitization" › "Server-side validation (always)". Decision: the purge guard is honoured, not bypassed, by classifying the column the D8 FK added; the write gates evaluate the same role inputs the projection shows.

Validated by base-failing tests and the three I-PG proofs.

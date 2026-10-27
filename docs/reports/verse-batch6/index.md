# VERSE-B6 Stage 1 evidence index

## Android

Resume: [agent context](../../batch6/agent-context/android.md). **Corrected client-candidate** product `d2a386cc1e86b3756e73cd0c338a97115ddad068`; final docs/evidence commit is in the relay handoff. [Aesthetic correction report](android/unit-f-aesthetic-2026-10-22.md), [78-check receipt](android/evidence/unit-f-aesthetic/verification.json), [source equality](android/evidence/unit-f-aesthetic/source-verification.json), [installed artifact](android/evidence/unit-f-aesthetic/installed-artifact.json), [ledger](ledger.md).

I6-F-AESTHETIC-01: removed CSS-state mirror; Aesthetic consumes the existing publisher state through VerseNav. Two client files only; Main/platform/native/backend/recipe/Studio trees equal prior candidate1a41e696. Existing legal binding only; activationfalse. All #718 corrections CLOSED by iMac#728, legacy geometry retired. Carry all unchanged proof. Six browser delta cases and shell compatibility case pass; three unchanged lint warnings, mandatory17/18/9603 passes. Old Phase2 scaffold fails its unchanged history-count assertion before reaching keyboard; no product repair taken from it.

A16 ordinary APKdc6337f8 installed/pulled equal;152assets/nohooks/same signer. Empty Search focus -> hardware Back -> Close -> next Feed -> Compose works without re-entry. Compose isolates the bar during focus/dismiss; Close restores it; Exit returns exact Main Hub. Account30 six drafts/zero actions, all rows/journal/local/sign-in/push hashes unchanged. CSRF changed/media cookies added, explicitly recorded. Launcher/keyboardoff/lockreleased/noforwards. Share sheet was accidentally opened and closed without action; source trace and native log in report.

Next: iMac only corrected Aesthetic dismissal/next-tab/isolation re-review with native1a00. NR-1/C6-NATIVE-01 remains uncleared until that pass. Assembly sources newest server0381fde8 and ios79221d415 remain separate; this candidate posts after both. CombinedR/owner production/Backend-live/deploy verification/release phone installs remain. No owner acceptance. L13 carried. MAIN UI TOUCHED:none this delta; Q5/Q10/Q12 approvals carried. NEW SYSTEM:none. D3/D8 advanced; D10 unchanged.

History: [previous candidate](android/unit-f-candidate-2026-10-22.md), [integration map](android/unit-f-integration-2026-10-22.md), [D/E](android/unit-de-final-2026-10-21.md), [C](android/unit-c-finish-2026-10-21.md), [B](android/unit-b-ready-2026-10-21.md), [source map](android/source-map.md).

## server

**Stage 2 (VERSE-B6S2, branch `server/verse-b6-s2` from R `9a2ca7cc`; R is live and installed):**
- **Set 1** (2026-10-22, `server-start`): the Command Panel settings audit for Reader (B6-2.05) and the shared panel (B6-2.08), in `stage2/cp-settings-audit.md`.
  - Fixed: S2-R-FAV (live favourites projection), S2-R-NOTES (notes screened), and L13 closed by `PATCH /verses/:id/design/visuals/position` (C6-S2-POS).
  - Tests: 17/17; the negative control on R fails 14/17; whole vitest has no new failures.
  - Client findings for the laptop: S2-CF-01..03.
  - Carried: the latent S2-SH-CFGCORE-01 and, for B6-2.11, S2-DEL-01/02.
  - Evidence: `stage2/evidence/s2-set1-tests.txt`.
  - Context file: `docs/batch6/agent-context/server.md`.
- **Revision 2, turn 1** (2026-10-25, `server-start`; brief VERSE-B6S2 r2): set 1 pushed; audit reconciled with the canonical register (`stage2/cp-settings-audit.md` §6).
  - CP-01 code facts S3–S27 (code halves): `stage2/server/cp-facts-code.md`.
  - CP-03 P0, server half: managed images unlisted and refused by the generic library (C6-S2-RES-MANAGED), Showcase work images readable only through the Work gate, Public-file narrowing refused (-NARROW), reserved metadata (-RESERVED). Proofs: I 63/63 (base 13/63), I-PG 44/44 (base 6/44).
  - Contract bundle `cp-v1`: `contracts.md` "C6-S2 bundle v1" and `shared/contracts/verseCommandPanel/v1/` (result states and 13 real-code fixtures).
  - Report: `stage2/server/cp-r2-turn1.md`; evidence `stage2/evidence/s2-r2-turn1-tests.txt`, `stage2/evidence/s2-cp03-resource-integrity-pgproof.txt`.
- **Revision 2, turn 2** (2026-10-26, `server-continue-after-source`): CP-04/CP-06 server halves.
  - Custom roles through the HTTP schema and honoured by the authorities; the moderation metadata-rewrite defect (proposed LG-ALL-members-14) fixed; O7 rank rule; operator `restriction`; role identity on `PUT /roles`; report `target_summary`; drift recorded on change; owner-audit `activity`.
  - Contracts C6-S2-GOV-ASSIGN, -RANK, -RESTRICTION, -ROLES, -REPORTS, -ACCESS, C6-S2-ACT, -DRIFT, -SETUP-SCOPE with 9 new fixtures (incl. the Showcase wall image path).
  - Proofs: governance I 50/50 (base 10/42); whole vitest no new failures.
  - Report: `stage2/server/cp-r2-turn2.md`; evidence `stage2/evidence/s2-r2-turn2-tests.txt`.
- **Revision 2, turn 3** (2026-10-26): CP-05 own held uploads (`pendingMine`), paging/search proven, `changedScopes`; CP-06 `not_applicable` metrics for Reader/Showcase, Reader publications observed, `health.summary` (never fine while monitoring is stale), About source (S5); W-2 five attachments: API + additive migration proven on disposable Postgres 25/25, **not applied** (`stage2/server/migrations-stage2.md`); TERM-04 cause confirmed. Contracts C6-S2-RES-PENDING/-PAGING/-SCOPES, -METRIC-NA, -PUBLISH, -HEALTH, -ABOUT, -W2. Report `stage2/server/cp-r2-turn3.md`; evidence `stage2/evidence/s2-r2-turn3-tests.txt`, `s2-w2-multi-attachment-pgproof.txt`.
- **Revision 2, turn 4** (2026-10-26): the iMac's SR-D55-01..04 on `d55c902b`: role removal and holder clears in one transaction (migration #2 `B6S2_2026-10-26_verse_custom_role_identity.sql`, proven 15/15, **not applied**; auth semantics, named for the owner) with a complete API-side fallback; complete `holderCount`; `activity.kind` system for actorless and `resource_created`; a `reason` on every moderation refusal (`member_not_active` for a departed kick, `role_removed`). CP-09: route-level disposable-Postgres proof of Leave (30 days, same persona on rejoin), archive/restore/enter and the roles PUT, 22/22; the add-on, analytics, content-events, moderation-plane, leave/restore, comments-table, channel-grants and invite-token proofs run. S23 corrected (enter after archive is 400). Contracts S2-5. Report `stage2/server/cp-r2-turn4.md`; evidence `stage2/evidence/s2-r2-turn4-tests.txt`, `s2-sr-d55-role-identity-pgproof.txt`, `s2-cp09-panel-writes-pgproof.txt`.
- **Revision 2, turn 5** (2026-10-26): the iMac's SR-C00-01..04 on `c00ed655`: one file left in a slot above 0 goes to v2; the receipt CHECK is NULL-safe (migration #1 re-hashed); Health keeps the last known check-in (`monitoring.reason`); a failed held-upload read is `pendingMine: null` + `unavailable`. The W-2 proof runs the real admission/supersession/release chain, 47/47. **O16 live read** (owner grant): S3 cause found (the live API runs with `DISABLE_PLATFORM_TELEMETRY_WRITERS=1`; owner action E1); W-1 diagnosed (human-review holds); S1–S27 live facts answered. Contracts S2-6. Report `stage2/server/cp-r2-turn5.md`; facts `stage2/server/cp-live-facts.md`; evidence `stage2/evidence/s2-r2-turn5-tests.txt`, `s2-w2-multi-attachment-pgproof.txt`, `o16/`.
- **Revision 2, turn 6** (2026-10-26): LG-S-work-held-01 (the author is told a work's picture waits for review); custom roles now pass Resource Core **writes** (turn 2 had honoured them only in the projection) and packs; **S2-DEL-02 (P1): the unclassified `verse_engagement_settings.updated_by` FK made the purge refuse every account deletion since 19 Oct**, now classified; S2-DEL-01 migration #3 (purge patch, sensitive, not applied); Overview snapshots dropped on archive/restore. Proven: invites, member actions, resource create (I-PG); Main card surfaces (I). Draft `stage2/release-proposal-stage2.md`. Contracts S2-7. Report `stage2/server/cp-r2-turn6.md`; evidence `stage2/evidence/s2-r2-turn6-tests.txt`, `s2-del-account-purge-pgproof.txt`, `s2-cp09-panel-writes-pgproof.txt`, `s2-cp03-resource-integrity-pgproof.txt`.
- **Revision 2, turn 7** (2026-10-26, `server-contract-request`): SR-D55-01 fallback fixed (without migration #2, holder-clearing role removals are refused before any write; the unsafe clear removed; release order #2 before the API); CP03-FREEZE-01 accepted for android `86a9781b` (three helper inventories, 9603/9603); execution line 224 and the Phase 8 receipt assertion classified obsolete and restated without weakening; O16 corrected to four sessions. Contracts S2-8. Report `stage2/server/cp-r2-turn7.md`; evidence `stage2/evidence/s2-r2-turn7-tests.txt`.
- **Revision 2, turn 8** (2026-10-26, `server-continue-after-source`): SR-CE9-01 fixed (error logs name the route template; the log boundary drops credential path segments; production-log exposure stated from code history, not read); android #812 R1–R4 answered (report decisions need `verse.moderation.resolve`; a repeated decision or decline is `replayed`; refusal reasons; one member's history with `subaccount_id`, `complete` and a typed 503; invite create carries `id`/`token_tail`; truthful grant labels and `recipeApplicable`); migration #2 wording corrected; CP04-AUTH-ANALYTICS-01 named. Contracts S2-9; 27 new fixtures; panel-writes I-PG 38/38. Report `stage2/server/cp-r2-turn8.md`; evidence `stage2/evidence/s2-r2-turn8-tests.txt`.
- **Revision 2, turn 9** (2026-10-26, `server-review-round`): round-contract on android increment 1 (client `4c74528c`, delta from `86a9781b`, against S2-8/S2-9): **changes-required**. RC-INC1-01 P1 (an uncertain answer shown as "Not saved"), RC-INC1-02 P1 (prototype Health coverage inverted), RC-INC1-03/04 P2 (role denial rule; report target labels), RC-INC1-05/06 P3. Report `stage2/server/round-contract-inc1-4c74528c.md`.
- **Revision 2, turn 10** (2026-10-26, `server-continue-after-source`): CP04-AUTH-ANALYTICS-01 (the analytics summaries gated on `verse.analytics.view`; before/after matrix, no built-in role changes; fixture `analytics.refused.permission`); the CP-09 write-proof inventory of all 37 SOURCE-WORKS rows, with new disposable-database proofs for member actions, member and resource reports, rooms and channels, pins, setup tasks, archive and remove/restore decisions (panel-writes 58/58, resources 53/53). Contracts S2-10. Report `stage2/server/cp-r2-turn10.md`; inventory `stage2/server/cp09-write-proof-inventory.md`; evidence `stage2/evidence/s2-r2-turn10-tests.txt`.
- **Revision 2, turn 12** (2026-10-26, `server-contract-request` #841 + the address-review #832/#835): SR-EE2-01..04 fixed (decisions need review and resolve; compare-and-set decisions with 409 REVISION_CONFLICT; the exact grant read; replay told apart from the target effect); SR-C8F-01 inventory corrected, with the admin-config route proof (design-05/06, the search release half, Reader identity); CP03-FREEZE-02 accepted (one entry, 9603/9603 on `0973c1d8`). Contracts S2-11. Report `stage2/server/cp-r2-turn12.md`; evidence `stage2/evidence/s2-r2-turn12-tests.txt`. Push blocked by the SSH agent after the reboot. (Pushed on the retry: server-source #845 at `d3a9cf4a`.)
- **Revision 2, turn 13** (2026-10-26, server-progress): the O13 / C6-S2-DECL declaration delta prepared and checked (11/11; freeze-neutral; no drift; not applied); Reader and Showcase creation proven on postgres:17 through the real writer (6/6); design-02 upload half and the curator database proof named as left. Report `stage2/server/cp-r2-turn13.md`; evidence `stage2/evidence/s2-r2-turn13-tests.txt`.
- **Revision 2, turn 14** (2026-10-26, server-progress): LG-ALL-design-02 proven from upload to live on one database (`verseB6S2DesignVisualUploadPgProof` 30/30: the real handler, staging, admission, worker release, outbox drainer and Config Core write; storage double; screening result supplied). It exposed a defect, fixed in `74f50e47`: the design visuals GET answered the private storage origin (contract S2-13). LG-R-recipe-03's curator write proven on postgres:17 (6/6). Report `stage2/server/cp-r2-turn14.md`; evidence `stage2/evidence/s2-r2-turn14-tests.txt`.
- **Revision 2, turn 15** (2026-10-26, server-source, iMac #851): SR-EE2-02, report decisions and their history in one transaction (migration #4 `decide_verse_moderation_report_v1`, written and proven, not applied; two-connection proof 11/11, 3/11 on the pre-fix code); SR-EE2-03, unreadable grants are unknown (503 / `channel_grants_available:false`), never `none`. Contract S2-14. Report `stage2/server/cp-r2-turn15.md`; evidence `stage2/evidence/s2-r2-turn15-tests.txt`.
- **Revision 2, turn 16** (2026-10-26, round-contract on android `33f64105`, the DESIGN GATE round): changes-required. RC-S211-01 (P1, an uncertain answer locks a production control indefinitely: no `onRecover`, `action` journal rows have no TTL), RC-S211-02/-03 (P2, "by another moderator"; "Details couldn't be loaded" after a decision), P3 notes; RC-INC1-01..06 fixed; 34 fixtures byte-equal. Contract S2-15 (docs). Report `stage2/server/round-contract-inc1s2-33f64105.md`.
- **Revision 2, turn 17** (2026-10-26, server-source, android #864): CP03-FREEZE-03 accepted (one entry, 9603/9603 on client `715df451`); desk contract check of the RC-S211-01 recovery fix (pass per C6-OPS class; RC-REC-01 for android); SR-S214-01 (`MODERATION_DECISION_UNAVAILABLE`), SR-AD8-TEST-01 (Leave window TZ-safe). Contract S2-16. Report `stage2/server/cp-r2-turn17.md`; evidence `stage2/evidence/s2-r2-turn17-tests.txt`.
- **Revision 2, turn 18** (2026-10-26, round-contract on android `cc688ebc`, DESIGN GATE successor): **review-pass; the gate's server label check passes.** RC-REC-01 fixed per S2-16; RC-S211-02/-03 and P3 -04..-07 hold; P3 RC-CC6-01 (pass the owner id). Report `stage2/server/round-contract-s2-16-cc688ebc.md`.
- **Revision 2, turn 19** (2026-10-26, server-source, android #875 CP04-DECL-01): Reader/Showcase invites declared in Members; Showcase moderation on and its member report entry; propagation per owner item 14 (new at creation, existing at next compile, optional refresh = owner's call at release); freeze unchanged 9603/9603. Contract S2-17. Report `stage2/server/cp-r2-turn19.md`; evidence `stage2/evidence/s2-r2-turn19-tests.txt`.
- **Revision 2, turn 20** (2026-10-26, server-source, android #881 CP03-FREEZE-04): the freeze reconciled with the CP-04 family round (207 commands, **9813/9813** on `aa9a7b8a`; 93 intended, 71 scanner corrections, 0 unclassified); the scanner's false absences fixed (review step, inline errors, imported requests; scanner contract 12/12 with negative checks), and three source contracts aligned (Execution, Phase 4, Phase 6); my turn-19 miss fixed (the Phase 4 per-recipe count). Desk check of the CP-04 adapters: all pass; CP04-ROLES-COPY-01 (android, P3), SR-ROLES-CAS-01 (server, P3, later), SR-TEST-INH-01 (inherited red checks). The owner's #134 release decisions are recorded in the release proposal §0. Contract S2-18 (no wire change). Report `stage2/server/cp-r2-turn20.md`; evidence `stage2/evidence/s2-r2-turn20-tests.txt`, `stage2/evidence/cp03-freeze-04/`.
- **Revision 2, turn 21** (2026-10-26, server-continue-after-source; **not published as a source**, per the coordinator, so android's CP-04 round stays on `7f8e1121`): SR-ROLES-CAS-01 source-fixed at `478c6674`. `rolesRevision` on GET/PUT `/roles` and an optional `expectedRolesRevision` (409 `REVISION_CONFLICT`, nothing written); migration #2 amended before any application (`p_expected_roles` under the row lock; re-hashed `f0b74f2b…`). Proofs 22/22 and 64/64 (62/64 on `7f8e1121`); vitest 2773/2779. Contract S2-19. Ships in the first CP-05 server-source. Report `stage2/server/cp-r2-turn21.md`.
- **Revision 2, turn 22** (2026-10-26, server-source, android #892): CP03-FREEZE-WIN-01 fixed. The freeze scanner's source paths are portable (`commandPanelFreeze/paths.mjs`; win32 and posix tests, negative control, static guard; scanner contract 21/21), and the command-panel contracts import by file URL. Freeze 9813/9813 on `aa9a7b8a`, `b396a8ab` and a CRLF copy. SR-ROLES-CAS-01 (S2-19) ships in this source for android's CP-04 round. SR-FREEZE04-MIX-01 annotated (93 + 70 + 1 mixed). Vitest 2773/2779. Report `stage2/server/cp-r2-turn22.md`; evidence `stage2/evidence/s2-r2-turn22-tests.txt`.
- **Revision 2, turn 23** (2026-10-26, server-address-review on iMac #897 + CP-05 readiness; **server-progress, no source**, per the coordinator): CP03-FREEZE-WIN-02 fixed (`moduleDir` via fileURLToPath; W7; scanner 24/24 from a checkout with spaces) and SR-MIG2-LEDGER-01 (the ledger names its DROP). CP-05: O10 compatible packs only (C6-S2-PACKS), a section-aware add-on offer (C6-S2-SVC-OFFER, `409 SERVICE_NOT_OFFERED`), resource restore contracted and proven (C6-S2-RES-LIFE, P8b), Verse archive/restore/leave fixtures from postgres:17 (C6-S2-LIFE), design-visual fixtures. Contract S2-20; vitest 2870/2876. Map `stage2/server/cp05-contract-map.md`; report `stage2/server/cp-r2-turn23.md`; evidence `stage2/evidence/s2-r2-turn23-tests.txt`.
- **Revision 2, turn 24** (2026-10-26, round-contract on android's CP-04 round `3c2f9194`, the CP-04 gate's server check): **review-pass.** Backend and contracts equal `8952c651`. The S2-19 CAS adoption is safe (revision on every save, 409 reloads and keeps the draft, no resend), and ROLES-COPY-01 and ROLE-FOCUS-01 pass. The proof table's server links are confirmed. P3: CP04-CAS-DRAFT-01, CP04-TABLE-01, CP04-FIX-ADAPTER-01. O10 decision for SR-PACK-GENERIC-01 recorded (narrow the generic kit). Report `stage2/server/round-contract-cp04-3c2f9194.md`.
- **Revision 2, turn 25** (2026-10-26, **the CP-05 server-source**): publishes turn 23 (S2-20) plus S2-21. The Verse Starter Kit is Channel Hub's (O10; every recipe keeps a pack); Leave again is typed (`VERSE_ALREADY_LEFT`); CP-04 access decisions (X0–X11) and Verse-target reports from Reader and Showcase (V1–V3) are proven on postgres:17. Panel writes 83/83; packs 59/59; vitest 2870/2876. Map `stage2/server/cp05-contract-map.md` (contracts at `471d20c6`); report `stage2/server/cp-r2-turn25.md`; evidence `stage2/evidence/s2-r2-turn25-tests.txt`.
- **Revision 2, turn 26** (2026-10-26, **server-source** answering android #909/#911, client `6992502c`):
  - CP03-FREEZE-05: the freeze is reconciled (20 traced values, **9813/9813**).
  - CP05-PHASE6-01: Phase 6 proves the owner gate on the Danger zone page (39/39, with 3 negative controls).
  - CP05-RECOVERY-01: **C6-S2-RES-OPS** (S2-22, code `961b472f`). The resource create takes an optional UUID `Idempotency-Key`, and a non-UUID key is ignored because the client already keys uploads. New settlement read `GET …/resources/operations/:id`. A repeated remove or archive replays. Every other write settles with a read.
  - Migration #5 is written and proven: I-PG P11, 65/65; not applied.
  - The desk check of the CP-05 adapters passes, with one finding for android: CP05-RECOVERY-CLIENT-01 (P2).
  - Vitest 2884/2890.
  - Report `stage2/server/cp-r2-turn26.md`; evidence `stage2/evidence/s2-r2-turn26-tests.txt`.
- **Revision 2, turn 27** (2026-10-26, server-address-review on iMac #916, changes-required on `e0854ff5`; **server-progress, no source**, per the coordinator, because android builds CP-05 on `e0854ff5`). Code `7a50a15b`, **S2-23**:
  - **SR-RESOPS-03:** the settlement read requires current create authority plus the ordinary read's gate; anyone else gets `403 FORBIDDEN`, with no oracle.
  - **SR-RESOPS-01:** replay and read rebuild the placement result. It is `partially_applied` when not attached, and `links:null` + `unknown[]` when the list is unreadable.
  - **SR-RESOPS-02:** a held upload's check is re-queued from the exact stored bytes on replay, with no second upload and nothing released. Otherwise the answer is a typed 503 with `details.held`, and the read reports `admission:{state}`.
  - **CP05-PHASE6-02:** the control is fixed.
  - **Migration #5** is amended before any application: `7d5509f1…`, rollback `ae7d5436…`.
  - **Tests:** I-PG P12 74/74, twice (8 of 9 P12 checks fail on the old code); HTTP 17/17 (14 fail on `e0854ff5`); fixtures 29/29 with 6 new; vitest 2913/2919.
  - Report `stage2/server/cp-r2-turn27.md`; evidence `stage2/evidence/s2-r2-turn27-tests.txt`.
- **Revision 2, turn 28** (2026-10-26, **server-source** answering android #918, client `890ddcbc`):
  - CP03-FREEZE-06 is accepted: one helper comparison (`recoverResourceAddition`, `useDurableDraft`), both traced. Freeze **9813/9813** (`daf34a5d`).
  - S2-23 (turn 27, `7a50a15b`) is published with its exact client contract.
  - Desk check of android's recovery: no resend on a refused read; replay partial and pending are named; unknown codes read "can't confirm". Findings for android: CP05-RESOPS-CLIENT-01/-02 (P1: the first 503 reads "Not saved" and releases the journal; a held upload whose check isn't queued reads "Awaiting review"), -03 (P2: the read drops `outcome`), -04 (P3: a 403 read leaves the journal pending).
  - Report `stage2/server/cp-r2-turn28.md`; evidence `stage2/evidence/s2-r2-turn28-tests.txt`, plus the probe.
- **Revision 2, turn 29** (2026-10-26, **server-progress**: increment 4 prepared; the iMac's #924 passed `ca65adb0`):
  - **Map:** `stage2/server/cp0607-contract-map.md`.
  - **C6-S2-DECL applied** (`f42ddca0`): Showcase O13 controls; Hub autoFocus 2 → 0. Item-14 propagation is proven (delta check 14/14), with fixture `cp07.manifest-capabilities`; freeze 9813/9813.
  - **C6-S2-INSIGHTS** (`900ee608`): per-recipe fixtures from the real serializer. Reader/Showcase "Posts" is `not_applicable`; "Likes on works"; "Channel requests waiting".
  - **C6-S2-SETUP-SUMMARY:** `recipeState.setup_summary`, owner-only.
  - **SR-TEST-INH-01 resolved** (`507acbd8`): six inherited reds classified and restated with evidence. Execution 150/150, Phase 4 18/18, Interpretation 36/36.
  - **SR-ORPHAN-VIS-01** deferred with disposition.
  - **Tests:** Showcase writes I-PG 26/26; vitest 2924/2930.
  - Report `stage2/server/cp-r2-turn29.md`; evidence `stage2/evidence/s2-r2-turn29-tests.txt`.
- **Revision 2, turn 30** (2026-10-26, after the rora-Server restart): the turn-29 work is published as the **increment-4 server-source** (S2-25; code unchanged).
  - Re-checked on android's CP-05 round `755fc050`: freeze 9813/9813; all source contracts green; focused suites 185/185.
  - The map is set to the published source, with the CP06-*/CP07-* findings.
  - Note `stage2/server/cp-r2-turn30.md`; evidence `stage2/evidence/s2-r2-turn30-tests.txt`.
- **Revision 2, turn 31** (2026-10-26, round-contract on android's CP-05 round `755fc050`, the CP-05 gate's server check): **review-pass.**
  - Backend and contracts equal `ca65adb0`.
  - S2-23 adoption passes: a 15-case probe of android's own recovery code against the server fixtures; CP05-RESOPS-CLIENT-01..04 reviewed.
  - The #903 P3s are fixed; CP04-IOS-01/02 pass.
  - Proof table: 48/53 server links match; 5 attributions corrected (CP05-TABLE-02).
  - P3s: CP05-RESOPS-CLIENT-05; SR-PENDINGMINE-ADMISSION-01 (server, optional).
  - Report `stage2/server/round-contract-cp05-755fc050.md`; evidence `stage2/evidence/s2-r2-turn31-tests.txt`, plus the probe.
- **Revision 2, turn 32** (2026-10-27, server-progress, not a source): CP-10 and CP-09 readiness.
  - The release proposal is now a runbook under the owner's grant: five migrations, data-preserving rollback, old-client checks, item 14, E1/E2, deploy-verified checks, phone smoke, standby.
  - Item 14 is proven on a disposable database (`verseB6S2Item14RefreshPgProof` 9/9), and an abort now prints its reason.
  - CP-09 population inventory: the server's answers depend on recipe × tier × capability only. Gaps G1–G8 and G10–G20 are listed.
  - SR-PENDINGMINE-ADMISSION-01 is source-fixed (S2-26, additive).
  - Report `stage2/server/cp-r2-turn32.md`; inventory `stage2/server/cp09-population-inventory.md`; evidence `stage2/evidence/s2-r2-turn32-tests.txt`.
- **Revision 2, turn 33** (2026-10-27): the **increment-4 server-source**, android #948.
  - CP03-FREEZE-07 is reconciled to `c5ba947e`: freeze 9813/9813. The setup context now carries the canonical `setup_summary`; setup contract 8/8 (5/8 on the old client).
  - CP09 gaps G1–G8 and G10/G12/G16 are on a database (PW 98/98, RI 80/80), each with a mutation control.
  - The CP-06/07 desk check gives one P2 for android (CP07-COMMENTS-STUCK-01) and P3s.
  - Publishes turn 32's work.
  - Report `stage2/server/cp-r2-turn33.md`; evidence `stage2/evidence/s2-r2-turn33-tests.txt`.
- **Revision 2, turn 34** (2026-10-27, server-progress): **CP-09 assembled.**
  - `stage2/server/cp09-proof-table.md`: 142 settings (CP-04/05 with the iOS column, CP-06/07), each link coded S/F/I/D/P.
  - The three gates: functional truth 66 met, usable presentation 78 met, device behaviour 19 on both phones. Each missing row shows where it closes (CP-06/07 phone passes, CP-09 phone turns, server G21–G23, deferred, release).
  - Usability tasks per recipe and the text-scale checks.
  - Report `stage2/server/cp-r2-turn34.md`.
- **Revision 2, turn 35** (2026-10-27): **CP-06/07 round-contract on android `ac94b2eb`: review-pass.**
  - Backend and contracts equal `2a31e55e`; freeze 9813/9813.
  - COMMENTS-STUCK, SETUP-NOCMD, PENDING-ADMISSION and CP05-IOS-01/02 pass.
  - P2 CP0607-LEGAL-EOL-01: the `verseNav.jsx` binding is the CRLF hash.
  - G23 is on a database (PW 102/102); G21/G22 deferred.
  - `cp09-proof-table.md` now has the A16 column.
  - Report `stage2/server/round-contract-cp0607-ac94b2eb.md`; evidence `stage2/evidence/s2-r2-turn35-tests.txt`.
- **Revision 2, turn 36** (2026-10-27, server-progress): **the final server-source prepared** (code `7fee5a87`).
  - SR-CHANNEL-KIND-01 fixed: channel create checks kind and policies; PW 104/104; S2-28.
  - The runbook is at the exact commits.
  - `cp09-proof-table.md` has the iMac's #962 iPhone cells (functional truth 76, presentation 93, 22 on both phones).
  - `server-complete-statement.md` is ready.
  - Report `stage2/server/cp-r2-turn36.md`.
- **Revision 2, turn 37** (2026-10-27): **round-contract on android `02a61e7b`: review-pass.**
  - LEGAL-EOL fixed (4 inherited on the LF tree).
  - The curator outcome classes match the API.
  - The Hub heading focus is client-only.
  - All 14 supplied-D cells match.
  - The new P2s CP09-A16-REPORT-SAFEAREA-01 and CP09-SETUP-BACK-01 are client-only.
  - Report `stage2/server/round-contract-02a61e7b.md`.
- **Revision 2, turn 38** (2026-10-27): **THE FINAL SERVER-SOURCE** (product code `7fee5a87`).
  - Carries SR-CHANNEL-KIND-01, G23 and the runbook at the exact commits (both branches' legal bindings by path, pre-checked: 4 inherited).
  - `cp09-proof-table.md` §3.5 has the A16 task results.
  - `server-complete-statement.md` is final.
  - Freeze 9813/9813 on android `02a61e7b` with this backend.
  - Report `stage2/server/cp-r2-turn38.md`.
- **Revision 2, turn 40** (2026-10-27): **the final server-source corrected** (code `625ad32b`, iMac #977).
  - SR-CHANNEL-KIND-01 alias boundary: one resolver per channel-create field, so the checked value is the inserted value.
  - PW 109/109; the published code gives 106/109.
  - S2-29; legal re-bound.
  - Report `stage2/server/cp-r2-turn40.md`.
- **Revision 2, turn 42** (2026-10-27): **ios-review pass on the final ios-source `95ae9d77`.**
  - The native tree `3c19c167` equals the client.
  - Attributions are correct.
  - The 7-day draft TTL is unchanged since R.
  - CP09-IOS-STATEMENT-01 server reading: no read lag. The real entry has no `verse.builder_config`, so the editor opens blank and Save clears the statement (P1 proposed, android; fix sources named).
  - Report `stage2/server/ios-review-95ae9d77.md`.
- **Next:**
  1. Android's client-candidate.
  2. The final server-source (SR-CHANNEL-KIND-01), then server-complete.
  3. The iMac's cumulative review.
  4. Assembly.

**Stage 1 state (2026-10-22, ASSEMBLED, then deployed and installed):**
- **Combined R** on `server/verse-b6-r` (base `dec33f21`): client `1557ccdd` (#740), server `0381fde8` (#726/#737), iOS `79221d41` (#736/#742).
  - Every tree equals its reviewed input; all 349 legal bindings match; `activationAllowed=false`.
  - Client build check: freeze 9603/9603, Vite built. Backend vitest: no new failures.
- **Release proposal:** `server/release-proposal-stage1.md`. ONE owner decision. Nothing is deployed or applied; production still answers `1805fe28`.
- **Next:** the owner's grant and direct session, then "Backend live", then `server-verify-deploy`, phone installs and `server-verify` (the final report).

**Before assembly (set 21, the FINAL backend):**
- **Set 21** (report `server/set21-2026-10-22.md`): the Q11 siblings are fixed in the deletion manifest (owner pre-approval #96).
  - `audience_service_tokens.created_by_user_id` → anonymise;
  - `audience_token_verse_grants.granted_owner_user_id` → purge (void or cascading rows only).
  - Proof 7/7 on PostgreSQL 17.11. Release-proposal inputs finalized below.
- **Set 20** (report `server/set20-2026-10-21.md`):
  - E-CREATE-RECOVERY-01: `runtime.operations.keyedCreateReplay: true` on the Reader and Showcase runtimes is the trusted signal that create keys are honoured. C6-OP.1 rule: fresh read, exactly `true`, else read-only recovery.
  - Freeze reconciliation 9 against android `dea5618a` (product `dbd2bca8`): `showcase:edit-statement` added (SC-3), count 202, and `useId` in four room/channel sheets. 9603/9603. Done on the owner's retry, after the SSH agent was reloaded.
- **Set 19** (report `server/set19-2026-10-21.md`): two items.
  - Freeze reconciliation 8 against android `583d8b02` (publication `2f401275`): Showcase Setup → embedded section; `EXIT_VERSE` gains the ShowcaseFrame sender. 9561/9561.
  - **E-PUBLIC-SHARE-01:** the public Showcase wall carries `share: { wallUrl }`, the canonical `/s/verse` link, or `null` with no public origin. Tests 23/23.
- **Set 18** (report `server/set18-2026-10-21.md`): two items.
  - Freeze reconciliation 7 against android `57418695` (publication `ecac83fc`): `owner:access-requests` → embedded access page, plus the legacy intent. 9561/9561.
  - **D-RECOVERY-01:** new `GET /verses/:id/moderation/reports/:reportId` (by-id status read, same gate and projection), and the queue's failed read is now `503 REPORTS_READ_FAILED` (it was `200 []`). Recovery contract in C6-OPS. Tests 9/9.
- **Set 17** (report `server/set17-2026-10-21.md`): freeze reconciliation 6 against android `8e0cb7f4` (publication `c4cd7579`). One entry: the Command Panel imports `authorizeRequiredRole` to omit actions a role can't use (presentation only). Freeze 9561/9561. Directive #86: no production reads through the relay; live-catalog facts go to owner-run checks in the release proposal.
- **Set 16** (report `server/set16-2026-10-21.md`): S-GRANT-NAME closed. The owner's `recipeState.channel_grants` and `access_requests` rows gain `member: {subaccountId, displayName} | null`, taken from the member's active Verse persona and never the Main profile. Tests 7/7 (6 fail on `9cbeab7f`). Freeze 9561/9561 vs android `af417060`.
- **Context file:** `docs/batch6/agent-context/server.md` (read it first in a fresh session).
- **Set 15** (report `server/set15-2026-10-21.md`): android's B6-D-FREEZE-01 (#676). The freeze is reconciled to android product `c820d5ac` (publication `af417060`), 11 comparisons: CH-4 accent-only design, moderation page selectors, selected-channel analytics, the ChannelHubPhone direct exit, the merged owner-checked approve/deny arm, and `ChannelAccessPage`, reviewed against C6-CH-GRANT. Freeze 9561/9561. S-GRANT-NAME closed in set 16.
- **Set 14** (report `server/set14-2026-10-21.md`): android's B6-C-FREEZE-02 (#665). The freeze is reconciled to android product `ac59d5dc` (publication `c82b5c19`): the `reader:design` payload shape (`designControls: ["accent"]`, implementing L10) and `designCustomize` gaining `useEffect`. Reviewed: owner gate, server owner check, stored values and locks unchanged. Freeze 9568/9568. **This backend-logic now needs android ≥ `ac59d5dc`** (intended). The iMac passed `ad661a16` (#662; SR6-09 closed).
- **Set 13** (report `server/set13-2026-10-21.md`): android's B6-C-FREEZE-01 (#656). The command freeze is reconciled to android product `106f865e` (publication `d7e98c0f`): the nine Reader entries for `READER_RUNTIME_ACTION` and its eight commands, `e77ceb17…` → `4ab9f5d8…`. The Add Reference repair was reviewed: same destination and gates; the server still enforces resource creation. Freeze 9568/9568. **This backend-logic now needs android ≥ `106f865e` for the freeze** (intended).
- **SR6-09** (iMac #652 on `c9963f51`; docs only, set12 §6): C6-MAIN-UPLOAD (contracts revision 13) now scopes the refusal to the refused file. It splits Main DM (B5 `definite`/`operation` fields) from Look Into (no receipt fields) inline sends, and records that a group update saves its name/description before the avatar 400, that an earlier profile slot may hold a pending admission, and group create's `201`. The Q10 executable and Q11 passed in #652; no code changed.
- **Set 12** (report `server/set12-2026-10-21.md`): the owner's Q10 and Q11 (directive #80).
  - Q10 (approved Main change "owner Q10 21 Oct"): `shared/stagedMediaUpload.js` types the byte inspector's refusal. A mislabeled image on any staged upload (Main DM and Look Into attachments, profile media, inline sends, group avatar, Verse uploads) answers `400 invalid_media_bytes` (`reason: content_inspection`) instead of 503/500. Client contract C6-MAIN-UPLOAD: android maps it to "this file can't be used".
  - Q11 (SENSITIVE, account deletion; a separate release item): `audience_token_verse_grants.granted_by_user_id` is anonymised by the deletion manifest. No SQL; proof 6/6 (C6-DEL-TRACKA).
  - Findings, not changed: two sibling Track A columns (`created_by_user_id`, `granted_owner_user_id`) and a wider list of about 60 unclassified actor-style columns (`evidence/set12-wider-census.txt`).
  - The iMac passed `3ea20bb2` (#640): SR6-01..08 all closed.
- **Set 11** (report `server/set11-2026-10-21.md`): SR6-08 calendar validation only (iMac #632). SR6-06 and SR6-07 were closed by the iMac on `d36df7d9`; the grants migration stays at `6f383961…`/`370c1675…` (unchanged this turn).

**Set 10:**
- **Set 10** (report `server/set10-2026-10-21.md`) fixes the iMac's #624 on `57f162fc`:
  - SR6-06: real byte-inspector refusals are typed through the real upload path;
  - SR6-07: grant actor columns are anonymised on account deletion, and the rollback drops the table;
  - SR6-08: cursor UUID/timestamp validation.
  The **grants migration is revised: sha256 `6f383961…`, rollback `370c1675…`** (supersedes `6b72dc06…`/`f92230e3…`). Pre-existing finding outside B6: `audience_token_verse_grants.granted_by_user_id` is not in the deletion manifest.

**Earlier (set 8 + SR6-06 first pass, `57f162fc`):**
- **This commit** recovers the interrupted set 8 turn (unchanged) and fixes the iMac's #606: SR6-06 typed permanent upload outcomes, committed-winner reconciliation, and the wording/label corrections. Contracts revision 9. Report `server/set8-2026-10-21.md` §6.
- **Set 8** (report `server/set8-2026-10-21.md`): the owner's Q4 (option B: anonymous artist on the public wall, canonical /s share links), Q5 (the Verse mute on Main's comment path; approved Main change "owner Q5 21 Oct"), Q6 (NEW SYSTEM per-member channel grants, C6-CH-GRANT, CH-L1 closed) and the approved repairs SC-4, SC-OP and CH-HIST-1. Contracts revision 8.
- **Two migrations written and proven, neither applied:** `VERSE_B6_2026-10-21_channel_access_grants.sql` (SENSITIVE, sha256 `6b72dc06…`, apply **before** the API) and `VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql` (`d41a871b…`, apply **after** the API).
- **Set 7** (report `server/set7-2026-10-21.md`): the command freeze is reconciled to android's client `3f124096`, so `test:command-panel-phase2` passes on the combination (freeze 9568/9568). New contract C6-CH-HIST (I6-CH-06) answers the Channel Hub history question, with named limitation CH-HIST-1 and a proposed keyset repair. **This branch alone fails the freeze until combined with android ≥ `3f124096`** (intended).
- Branch `server/verse-b6` from the base `dec33f21`. **The backend differs from the deployed R `1805fe28`**, so Stage 1 needs a backend deploy. Backend product commits:
  - `3f048715` (set 2);
  - `2609c1c9` + `db2626d1` (set 3);
  - `394d0d87` (set 4);
  - **set 6** (this source).
- **Set 6** fixes SR6-01..05 (report `server/sr6-address-2026-10-21.md`):
  - SR6-01..03: a keyed Reader create is atomic on the existing B5 receipt boundary, with typed outcomes;
  - SR6-04: report dedup fails closed, plus the report-uniqueness migration;
  - SR6-05: Reader setup from existence reads, with `done: null` = not observed.
- **One migration is written and proven, not applied:** `backend-logic/scripts/sql/VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql` (sha256 `d41a871b…`, rollback `0d275188…`). It goes into the single release proposal; apply it **after** the B6 API is live.
- Set 4: this branch alone fails the client freeze by one entry until combined with android ≥ `f08d42f7` (intended; C6-FRAME-01).
- ios-review of `31456da5` (native `1a00eb44`): **pass**, with the binding assembly gate C6-NATIVE-01.
- Contracts: revision 6 in `contracts.md` (set 1 `6837a695`, set 2 `9ef733b7`, set 3 `c0e456cd`, set 4 `a8c3ee5a`, set 5 `48d078d8`).
- Q4–Q6 decided by the owner (21 Oct) and implemented in set 8.
- Production read-only at B6 start: `/health` `deployedSha` `1805fe28`, 14/14 workers; Railway `9df352ba`; Vercel `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`.
- Combined branch `server/verse-b6-r`: not created yet.

**Release-proposal inputs, FINAL for assembly (set 21; all database items owner pre-approved 22 Oct, #96; applied only at release under the owner's written grant in a direct session, never through the relay):**

Order of operations:

| # | Step | Item | sha256 (file) | Sensitivity | Rollback |
|---|---|---|---|---|---|
| 1 | **before the API** | Grants migration (owner Q6, C6-CH-GRANT): `backend-logic/scripts/sql/VERSE_B6_2026-10-21_channel_access_grants.sql` | `6f383961acd21599ab87c3acd24cfa3180947683f19d925aed9cb0682f2b2d92` | **SENSITIVE**: authorization (two SECURITY DEFINER authorities patched, a new admission path) and account deletion (three account columns) | `…_channel_access_grants.rollback.sql` `370c1675ef471b7de270f680290762cf31265e92764651dcea6e3682f53856c1`: **API rollback FIRST, then this at once** (drops the grants table, restores both function md5s) |
| 2 | **the API deploy** | Backend bytes differ from deployed R `1805fe28` (Railway, guarded GitHub-sourced method). It carries Q10 (`shared/stagedMediaUpload.js` `4390be34…`; approved Main change "owner Q10 21 Oct"), **Q11 plus siblings** (deletion manifest, `roraArch/contracts/accountDeletion.js` `707e700b…`; SENSITIVE: account deletion; no SQL) and E-CREATE-RECOVERY-01 (`runtime.operations.keyedCreateReplay`). Showcase create needs `RORA_VERIFIER_KEY_ACTIVE`/`_K1` (names present) | — | Q11: SENSITIVE (account deletion) | Railway `446995f5`, or the then-current target re-read at P0; never `79b56524` or `4d2327da`. Q11's rollback is the API rollback; ids already cleared stay cleared |
| 3 | **after the API is live and verified** | Report open-uniqueness index (SR6-04): `…_verse_report_open_uniqueness.sql` | `d41a871bd14dca75dec8939f125010c1566ae011784d13a2e3e9b23cf44adb59` | low (a new partial unique index) | `…_verse_report_open_uniqueness.rollback.sql` `0d275188b8752bc42ba3f1998836a3169b0018287506055f115613be04b90d8f` (drops only the index); also run it if the API is rolled back to pre-B6 |
| — | **phones** | Gate C6-NATIVE-01: native `1a00eb44` ships only with every /verse input surface proven on iPhone | — | — | — |
| — | **no ordering** | E-CREATE-RECOVERY-01: clients resend a create only when a fresh runtime read says `operations.keyedCreateReplay === true`, so the client may ship before or after the API. Schedule no API rollback without the owner (one-request exposure window) | — | — | — |

**Owner-run checks at release** (directive #86: nothing read through the relay):
- **Before step 1:**
  - `md5(pg_get_functiondef(…))` of `assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)` and `authorize_owned_media_v4(uuid,bigint)` equal the fixtures in `tests/fixtures/verseB6LiveChannelAuthority.json`. The migration's exactly-once anchors refuse on drift anyway.
  - `verse_channel_access_requests` has no member with two pending rows for one channel.
- **Before step 2:** `purge_account_database_v2(bigint,uuid,jsonb,text)` md5 is `9772ff20bb95261259ab035613c2f616`, the loop Q11 and C6-CH-GRANT were proven against.
- **Before step 3:** the duplicate-open-report pre-check query (`server/sr6-address-2026-10-21.md` §3) returns no rows.
- **After each step:** verify the catalog (indexes, constraints, RLS, grants) and do a service_role read of each touched table (D-066 for the new grants table).

**Named follow-ups, not in this release** (other census findings): the wider list of about 60 actor-style columns outside the manifest (`server/evidence/set12-wider-census.txt`; e.g. `verse_resources.created_by_user_id`, `verse_outreach_drafts.created_by_user_id`, moderation, legal and worker actors), for its own deletion-audit track. Main post create and the legacy Feed post still answer 500 for an inspector refusal (not covered by Q10).

**Read, in order:**
1. `docs/reports/verse-batch6/server/set12-2026-10-21.md` (Q10, Q11), `set11-2026-10-21.md` (SR6-08), then `docs/reports/verse-batch6/server/set10-2026-10-21.md` (#624 fixes, revised grants migration), then `set8-2026-10-21.md` (Q4–Q6, SC-4, SC-OP, CH-HIST-1), then `set7-2026-10-21.md` (freeze reconciliation, C6-CH-HIST), then `docs/reports/verse-batch6/server/sr6-address-2026-10-21.md` (set 6: finding → fix → test, the migration, android's contract changes, limits).
2. `docs/reports/verse-batch6/contracts.md`: C6-OP.1, C6-OPS, C6-SETUP, C6-LIM, C6-SCHEMA (revision 6), then C6-CMD.R/SC/CH/SH, C6-DS, C6-MAIN, C6-AUTH, C6-ID, C6-FRAME-01, C6-NATIVE-01.
3. `docs/reports/verse-batch6/server/set4-2026-10-21.md`, `set3-2026-10-21.md`, `set2-2026-10-21.md`, `unit-a-2026-10-20.md`, `ios-review-31456da5.md`.
4. Evidence in `docs/reports/verse-batch6/server/evidence/`: `sr6-tests.txt`, `sr6-pgproof.json`, `set4-tests.txt`, `set3-tests.txt`, `set2-tests.txt`, `unit-a-focused-contract-tests.txt`.
5. `docs/reports/verse-batch6/investigations/server/PROVENANCE.md`.

**Next server work (planned order):**
1. The iMac's reviews (set 6 SR6 re-review; set 8 server review); fix only what they find.
2. Android's command-freeze deltas each turn (#75); contract requests from android.
3. Android's contract requests; remaining 1.19/1.20/1.23 items from slices; the SC-OP and Showcase setup (SC-4) candidates if the coordinator wants them in Stage 1; the L5 finalization-failure fixture.
4. Assembly on `server/verse-b6-r` and the single release proposal (backend deploy + the one migration).

**Environment notes:**
- Disposable-Postgres proofs: `startDisposablePostgres(label, { image: "postgres:17" })` (the Supabase image isn't cached here). Embedded proofs need `LD_LIBRARY_PATH` pointed at a temp dir of soname symlinks to `backend-logic/node_modules/@embedded-postgres/linux-x64/native/lib/*.so.*`; never edit `node_modules`.
- Directive #86 (standing): no production read of any kind through the relay (no `.env` values, no psql). Facts that need the live catalog become owner-run checks in the release proposal; the `/health` `deployedSha` HTTP check stays allowed.

**Board:** set 1 = `6837a695` (#572); set 2 = `9ef733b7` (#579); set 3 = `c0e456cd` (#583); set 4 = `a8c3ee5a`; ios-review = `48d078d8`; set 6 = `f74dc0b6` (#599); set 7 = `a52c6cbf` (#601); set 8 + SR6-06 = `57f162fc` (#614); set 10 = `d36df7d9` (#628); set 11 = `3ea20bb2` (#636; iMac pass #640); set 12 = `c9963f51` (#647; iMac #652: executable and Q11 pass, SR6-09 docs); SR6-09 = `889bf5c2` (#655); set 13 = `ad661a16` (#658; iMac pass #662); set 14 = `b1ad95e7` (#667); set 15 = `9cbeab7f` (#678); set 16 = `2b0b72a7` (#683); set 17 = `7bd70271` (#687); set 18 = `01fc78ab` (#692); set 19 = `432aa608` (#700); set 20 = `ddb52f47` + `8a35c216` (#709); set 21 = the FINAL server-source after this commit (Q11 siblings, release inputs). ios-review of `b4accbf8` = `1e7e0c63` (#612). Carried, not B6: the iPhone timeout diagnosis is on origin `server/b5-timeout-diagnosis` `f418a945`.

## iMac

Updated22 October2026 UTC. **Final client1a41e696: changes required only for Aesthetic dismissal in the newly tested NR-1 classes.** [Consolidated report](imac/client-review-1a41e696.md), [paired correction board](imac/evidence/client-review-1a41e696/review-board.html), [native gate](imac/evidence/client-review-1a41e696/native-gate.json), [context](../../batch6/agent-context/imac.md).

- **Current iOS publication:** [docs-only source refresh](imac/ios-source-refresh-2026-10-22.md), corrected directive98. New ios-source is this publication's HEAD; native tree3c19c1672ae73f92c270ef583e5d9100c39490c8 equals b4accbf8 exactly. Native implementation is complete; client acceptance/NR-1 are separate. Server reviews source equality; later formal ios-complete follows corrected-candidate pass. No build/phone/repeated test work. The [preceding checkpoint](imac/ios-completion-gate-2026-10-22.md) records superseded scheduling guidance, not a new native defect.
- **#718 findings CLOSED:** I6-D-PROFILE-01, I6-E-TEXT-01, I6-E-COMMAND-01; F6-D-TARGET-01, F6-E-META-01, F6-D-IDENTITY-01, F6-E-CABINET-01, F6-E-FIXTURE-01. Both schemes100/200CSS; profile min6.113, White Cube placeholders6.316; named44pt utilities. No unapproved Main change.
- **New acceptance finding:** I6-F-AESTHETIC-01 stale keyboard mirror hides bottom navigation after Done/Close. Android must synchronize the Aesthetic signal consumer; NR-1/C6-NATIVE-01 remains uncleared. Aesthetic caption and Music Verse139 search/action visibility pass the actual native captures; conservative visualViewport geometry initially suggested9.5–10.156px overlap, but both complete fields are above the floating accessory. I6-F-LEGACY-01 is retired as measurement mismatch, not a defect. iPhone-only native gate evidence, not a paired claim or proven old-binary regression.
- **Focused proof:**8product files; Main/Reader/Studio/backend/shared/native unchanged client delta.6artifact hashes+1225Android entries verified;340peer checks,146 independently recalculated.12independent WebKit cases;80iPhonefixture captures,28keyboard,8Mainreturns,184checks allpass.17/18/9603 gates pass. All earlier unchanged layout/Main/Studio proof carries; no repeated complete matrix.
- **Delivery boundary:** ordinary review compositionb55c637f, ZIPcf623eea restored once;152assets/nohooks; account28/me200/19drafts+3failed unchanged, all22rows/working+durable journals/push exact. Feed/no keyboard/dialog, WDA stopped. No combinedR/B6-1.26 delivery or owner implementation acceptance.
- **Previous final slice:** [43be6ef3](imac/slice-review-43be6ef3.md), #718. Its three findings are now closed above; all unrelated passes carry by exact source map. Its seven exact-TTL expiries26→19 remain historical; no further expiry this turn.

- **Previous completed combined review:** [exact445447c0](imac/slice-review-445447c0.md), changes-required#702. I6-C-STUDIO-01 and approved Q12/I6-C-MAIN-01 closed. Its four Hub findings received the current re-check: three close, PROFILE-01 remains partial; STATUS-01 closes. Carry its unchanged passes by source map. No whole-Stage1 or owner implementation acceptance.

- **Historical Unit C review (Preview and Main proposal now closed by current review):** [exact56504](imac/slice-review-56504e6f.md).149 iPhone captures,30 keyboard cases all outer0/contained;4 shelf offsets restored exactly;8 works start0;53 editor-isolation and43 sampled44px-target checks pass. Paired Android90 final receipts independently checked513/513, plus source-equal C2 and Unit B carry. Independent33 design/Creator and18 role/lifecycle/partial-operation tests pass; mandatory isolation17/operations18/freeze9568 and both Xcode builds pass. D1–D7,D9–D12 pass within stated Reader scope; D8 fails paired Preview clipping. Only a focused preview correction/re-review is required. I6-C-DEVICE-01 resolved; I6-C-MAIN-01 remains unshipped/owner disposition. Main only approved Q5/Q10 source changes. NR-1 Reader Studio/legacy/Creator input classes advanced; other recipes/Aesthetic/live legacy remain release gates.
- **Current slice pass:** [a4662cfa review](imac/slice-review-a4662cfa.md), [retry evidence](imac/evidence/slice-review-a4662cfa/retry-a2/). **SLICE-05 closed; Unit B clear.** P2/I:20 published iPhone captures,8 failed-state pages +4 specimen sets,372 role appearances at normal/200%,75 receipt checks pass; paired with inspected A16 evidence (76 captures,391 checks,178 hashes,2336 ratio recalculations). Cream/dark iPhone failed explanations12.33/11.96; fonts/schemes retained. Only2 CSS product files change; Main fallback reconstructs exactly. Reused compositionb77481c66 (f5e58bc76+native1a00), no rebuild. Fixture153/153 then ordinary152/152 installed assets match. Ordinary ZIPf177f336 restored under fresh gates; account28/26drafts+3failed exact rows/journal/durable/push preserved. No fixture/scale, Main Feed/no keyboard/dialog, WDA/forwards/lock clear. Earlier passes carry; no full journey repeat. I6-C-CMD-01 stays nonblocking Unit C.
- **Previous slice review:** [33140e42 containment delta](imac/slice-review-33140e42.md), [evidence](imac/evidence/slice-review-33140e42/). C: publication/build a9e801ab equality; only 12 added Reader phone CSS lines in the product delta. P2/I: 52 A16 captures / 676 boxes and 22 fresh iPhone captures / 360 boxes pass containment, normal / 200% cream/dark; Publishing retains both insets and configured font. 344 independent Android receipt checks pass. **SLICE-04 closed. SLICE-05:** cream Command Panel failed-state explanation has 1.209:1 composited contrast (normal and 200%); the shared failed-state color ignores the light palette. Dark control is 9.409:1. This was the then-only Unit B blocker and is now closed by the a4662cfa paired review above. I6-C-CMD-01 names operational copy/legacy utility labels for Unit C without adding a gate. Carry all other [15ed3a31](imac/slice-review-15ed3a31.md), [de6ddf4a](imac/slice-review-de6ddf4a.md) and [31a7b2f3](imac/slice-review-31a7b2f3.md) passes. Fresh iPhone identity keyboard checks at 200% retain outer0 / visible508 in both schemes.
- **Previous review evidence:** [31a7b2f3 review](imac/slice-review-31a7b2f3.md) carries unchanged Reader title-start/list/Focus, discussion field/send, safe areas and icon checks. Its old palette/return defects are superseded by the current delta results. Device interruption and old gate-name correction remain recorded history, not an active blocker. NR-1 remains for other recipes/Studio/legacy forms.
- **Latest design/findings source:** [Showcase direction and six findings](imac/showcase-direction.md), [all three layouts / physical comparison / same-layout-two-Verse / journey boards](imac/boards/showcase-direction.html), [current iPhone evidence](imac/evidence/showcase/). Promenade empty and populated plus Home Rail inspected; landscape674×461 and square736×736 detail preserve aspect. Owner toolbar and floating command crowd art; safe-area overlap; native discussion focus pans260px, Done restores0/896; Home Rail collection558→457 on Back; Main Joined510→0. Cabinet/portrait/held/unavailable/Android/large text still need fixtures. B6-1.14 in progress; C6-AUTH.Q1 alternatives were mapped without selection in the historical board; current owner Q4 now chooses B (see accepted checkpoint below). Actual V1 presets propagate through proposed home/detail/Menu/error; no changed product or install.
- [Channel Hub inventory and direction](imac/channel-hub-direction.md), [boards](imac/boards/channel-hub-direction.html), [Hub evidence](imac/evidence/channel-hub/) carry unchanged. Three Hub roots and V1/V2 8-surface/14-coordinate contracts mapped. Stage Rail baseline pans388px; other-layout/history/media/Android fixtures remain open. Server57f162fc C6-CH-HIST now supplies keyset (created_at,id), raw hasMore and renewed authorization; isolated continuation passes; strict calendar/offset rejection is now independently verified at3ea20bb2 (SR6-08 closed). Current exact445447 review now covers I6-CH-06 with keyset continuation, isolated ordering/races and paired50→100 native history; the historical timestamp-only before path retains its old limit. [Showcase source inventory](imac/showcase-inventory.md) now links the physical/design supplement; native attribution uses server artist persona, not the older Feed adapter's author field.
- **Latest server review:** [exact ad661a16 docs/freeze delta](imac/server-review-ad661a16.md), [evidence](imac/evidence/server-review-ad661a16/). **REVIEW-PASS; SR6-09 closed.** Main DM/Look Into receipt rows now differ correctly; refused-file and partial group/profile boundaries match unchanged handlers. Seven files, docs/test data only; no product/legal/migration change. Independent combined ad661a16 + Android d7e98c0f (product106f865e) isolation/operations18/freeze9568 pass. Five derived freeze structures match except informational lines; exactly10 old-baseline values differ across9 Reader entries, no other changes.3486 snapshot blobs verified. [c9963f51 executable/Q11 review](imac/server-review-c9963f51.md), SR6-01–08 and all earlier passes carry with their original proof scope. Grants BEFORE API/report index AFTER remain unapplied; Q11 separate SENSITIVE item. No Unit C physical review, backend completion or deployment inferred.
- **Native contribution:** [native repair and physical verification](imac/native-origin-report.md), [native/web frame contract for android](imac/native-frame-contract.md), [build/device evidence](imac/evidence/native-origin/). Native policy66 checks pass; both measured outer pans become0 while the real keyboard cover388/visible508 remains. **I6-NATIVE-02: combine with android’s frame before release; old Reader leaves discussion field y599.5–687.5 below the keyboard.** The test build was installed once, then exact baseline`dec33f21` restored once in place; the last device receipt is B5. Both receipts are in the native report. Server inbox #591 reviews exact native source31456da5 as pass with binding condition NR-1: before any owner/release build, focused-input physical iPhone proof for every surface class reached by the broad Verse hold (Reader, Channel Hub, Showcase, Command Panel, Studio, Aesthetic and live legacy). Carry into the next native/slice task; no native integration clearance is inferred here.
- [Current physical Unit A report](imac/unit-a-phone-report.md): consumable Reader findings, iPhone Aesthetic study, Android reconciliation, exact evidence/coverage and preservation. Earlier [Unit A](imac/unit-a-report.md) and [retry a2](imac/unit-a-retry-report.md) retain history; their automation blockers are resolved.
- [Reader direction](imac/reader-direction.md); [three-layout before/after](imac/boards/reader-direction.html); [Aesthetic principles and same-layout/two-Verse board](imac/boards/verse-principles.html). Portable PNGs and actual registered preset projection JSON sit beside the HTML. C/I design directions; Reader and Hub checkpoint acceptance is now recorded below. Implementation and physical acceptance remain separate.
- [Current iPhone evidence](imac/evidence/unit-a-phone/) and [received Android evidence/provenance](imac/evidence/android-received/provenance.json). Android baseline source `9b598e980fd4febb3611a577da732a7d3cb42eec`; initial server contract source consumed `6837a695be874524d345d96aeac3835deb352760`. The later server bundle through exact `a8c3ee5a71935a628f619ef08967517e3d52c70c` now has the review above. Android f08d42f7 was inspected only for FRAME-01/source-freeze compatibility, not cleared as a client slice.
- [Imported investigation provenance](investigations/imac/PROVENANCE.md), 138-file hash manifest and historical 35/35 layout check remain unchanged. No old product tree was merged or built.

**Owner checkpoint Q1–Q8 (21 Oct; current dispatch, authoritative O):** Reader homes accepted as drawn: Ink collection-first, Reading Room rooms/topics, Broadsheet lead/Also in this edition/catalogue. Broadsheet compact official native-font top title, no masthead. Each Reader layout keeps its own navigation plus Menu pages/Rora exit, no Aesthetic bottom tabs. Hub Switchboard/Stage Forward Rail/Community Map accepted; two Verses differ through existing configuration, no new creator options Stage1. Server Q4=public Showcase optionB, Q5=Verse mute on Main comment sheet (approved Main UI change, cite **owner Q5 21 Oct**), Q6=per-member Hub access grants. Those backend changes carry their57f passes; d36 closes SR6-06/07 and3ea20bb2 independently closes SR6-08. Source review is complete for this delta, not a production or whole-Stage1 acceptance. Prior reports stating these decisions were pending are historical, not current blockers.

Historical baseline physical findings: paired Reading Room status/dock overlap despite delivered native insets, desktop member panel, correct Main route but lost Main list position. iPhone additionally reproduces work offset inheritance/lost collection position and outer WebView pan (37px empty menu search;388px empty discussion). Native Done restores viewport. Focus launcher is inert but visibly overlaps; ReaderDialog and long paging still need coverage. Native outer-origin correction is committed and physically tested; no shared-client repair is in this branch. The native-only test is not a cleared keyboard journey.

**Current device preservation:** ordinarycf623eea onb55c637f,152/152assets/nohooks; account28/me200/19drafts+3failed. All22rows/wholejournal7cf019f5/durable/push match the pre-review state. Feed/no keyboard/dialog, WDA/forwards stopped. [Preservation](imac/evidence/client-review-1a41e696/phone/preservation-receipt.json), [cleanup](imac/evidence/client-review-1a41e696/phone/cleanup.json).

VERSE DIRECTION: current exact43be6 D1-D10 score and paired board are in the final review. D1-D4/D9/D10 pass scoped; D5/D6/D8 require three corrections; D7 contracts pass with the named corrected Android fixture follow-up. Reader/Hub/Showcase directions remain owner accepted Q1-Q9; implementation acceptance is separate. Prior Aesthetic principles and same-layout boards carry; no copied Aesthetic assets or Main styling.

Next: Android addresses I6-F-AESTHETIC-01 only, then exact delta review of that native integration correction. Carry all confirmed recipe/Studio/Main proof. Server must retain NR-1 and release gates; no new owner action. Read the single context first.

Leave unrelated untracked `docs/reports/main-batch5/ios/device-readiness-20261020.md` untouched and uncommitted. Never reset/clean another checkout. Live ledger remains Android-owned; use this index and handoff for its updates.

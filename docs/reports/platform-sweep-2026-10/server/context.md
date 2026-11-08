# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.7: server-source for android #2255 (corrective final fold after the 492 scope cap)

- **Last task:** `server-contract-request` / exec `server-mw7ozzzh-m0fbi`, causation `a8b26ff2-…` (android
  `65ac79cd`). Report: `round-227.md` §12. Evidence: `evidence/round-227/fold-2255.json`.
- **Change:** 4 bindings back to android `1c1bafa7` bytes (`composerStages.js`, `useComposerStages.js`,
  `authoredPosts.js`, `useAuthoredPosts.js`). Combined tree legal 357/357, freeze 9813/9813.
- **Server-only head:** legal shows 6 mismatches (271, 274, 329, 379, 380, 382) plus the 494 freeze surface. This needs
  the 2.2.7 CI disposition extended from `cb5ddce5` to this head.
- **`cb5ddce5`:** iMac PASS #2254 under the coordinator CI disposition (2.2.7).

- **Earlier this round:** `server-contract-request` / exec `server-mw7oc3g4-1efek`, causation `f2be8034-…` (android
  `23c86837`). Report: `round-227.md` §11. Evidence: `evidence/round-227/fold-2245.json`.
- **Fold:** 8 client bindings (`round227Posting`) folded, verified against `23c86837`; 357; `activationAllowed=false`.
- **494 freeze:** `destination-behaviour.json` → `45c5e3ae` (only `embedded.logs.http.viaImportedHelper` +
  `useVersePostOutcomes`; regenerate-derived). Combined tree 9813/9813 and legal 357/357.
- **Server-only head:** Legal Artifact Integrity and Frontend Lint And Build are red SOLELY on those 8 bindings + that
  freeze surface (the 2.2.6 pattern). This needs a coordinator CI disposition; android's combined client-source must
  be green on every job.
- **Previous server-source `bdb7840f`:** iMac PASS #2241 (492 receipt + migration 47). `3bbac40d`: PASS #2234 (769).

- **492:** composer-stage `.3`: the post-stage status carries `consumer` (none / post {id, posted|removed|unavailable}
  / unknown). A consumed but expired or cleaned stage answers `state: "consumed"`. Migration 47 adds
  `composer_stage_consumer_v1` (owner-scoped definer read, EXECUTE for `service_role` only):
  - forward `9ce11d0d`, verify `03eb24eb`, rollback `17e9b1b0`;
  - proof steps in `composerStageConsumers.pgproof.mjs` (PG17);
  - API in `shared/composerStagedMedia.js`;
  - 15/15 tests with fixtures `consumerFixtures`;
  - RED 9/15 on `3bbac40d`.
  The logging answer is `POST /platform/client-errors` (four scalar fields). The owner log is server-only.
- **Previous server-source `3bbac40d`:** iMac **PASS #2234** (769 fixed). 767, 768, 124, 117, 120, 122, 487, 123 and 490
  were accepted.
- **Branch:** `server/platform-sweep-227`. The head is the new server-source, also fast-forwarded to
  `server/platform-sweep-227-r`.
- **767/768:** migration 46 (2 partial unique indexes + an AFTER trigger on `moderation_subject_state`).
  - Once-only is the database's guarantee.
  - Every removal path is logged (API, moderator, worker, migration 27 SQL).
  - The API hook was removed: `repository.js` is back to `c75ed856`.
  - Contract `verse-post-outcome-log-2026-11-08.3` (shape unchanged).
  - Proof `versePostOutcomeOnce.pgproof.mjs` now 15/15 (PG17), in the CI chain.
- **124 (owner decision):** worker mapping `sfw-2026-11-08.1` (certain-only) is the default; the launch mapping stays
  resolvable. Worker deploy needed (rollback `577d7bc1`). Grant steps: M-1 (policy pin check, guarded update if
  pinned) and M-2 (count the holds; release only on the owner's word).
- **Accepted and carried:** 117, 120, 122 projection, 487, 123, 490.
- **Call push:** coordinator decision: NOT in 2.2.7 (backlog PS-FEAT-CALL-PUSH).
- **Bindings:** `repository.js` → `c75ed856`; `callService` `1d882c8e`, `verseService` `21f64bff`, `showcase`
  `ecb9912a` carried; 357; `activationAllowed=false`.
- **Live:** still R2.2.6 `f8b758bf` (API `bb003461`, worker `577d7bc1`).

## 2. NEXT STEP

1. android incorporates this source once (bound files final), runs guarded builds and publishes one all-green client-source. The iMac reviews this delta of `bdb7840f` (release.json + one frozen file only). It carries exact-head CI: Backend Suites through the
   `-227-r` push.
2. android: no client change for Verse Logs (the `.3` shape is unchanged). The 490 in-app answer paths only.
3. The 2.2.7 assembly on the coordinator's approval. R goes on `server/platform-sweep-227-r` (fast-forward from this
   head). It needs:
   - migrations 46 and 47, each with its verify;
   - an API deploy;
   - a worker deploy;
   - grant steps M-1 and M-2.
   No new variable.

## 3. OPEN ITEMS / REGISTER / DECISIONS

Done on source this turn (all fixed-unverified):

| Item | Register | What |
|---|---|---|
| S-05 | PS-LEGAL-API-110 (supersedes PS-LEGAL-API-DEL-ALERT) | review-waiting deletion keeps `essential.account_deletion` failed (`deletion_review_pending`); no repeat mail; warning log |
| S-06 | PS-DEL-API-112 | outreach draft creator classified as anonymise |
| S-08 | PS-LEGAL-API-111 | a held account is hidden from search, profile, `/pullUser` and friend requests |
| S-02 | (feature) | PhotoDNA matcher OFF by default; migration 43 bucket (sensitive, pre-approved; proof now 18/18) |
| urgent | PS-SAFE-DB-116 (P1) | 43 verify/rollback vs live storage delete-protection triggers (§5p) |
| iMac #2192 | PS-SEC-DB-763 (P2, iMac's ID) | 43 verify enumerates the full SET-enabled role closure (§5q) |
| S-04 | (feature) | Cloudflare CSAM notice: withhold first (migration 45), then the normal match handling, root portal action |
| S-03 | PS-3.23 (implemented, OFF, unverified against NCMEC) | automated CyberTipline reporter: one report per case (migration 44), in-memory bytes, manual fallback, portal state |
| S-01 | (accepted as owner) | `GET /calls/incoming`, `createCall` `video` (`call_media`) and the `verseName` card; contract `call-incoming-226.json` + 6 route tests |

- **S-07 (PS-LEGAL-WEB-113), S-09 (PS-LEGAL-WEB-114 deferred to the NCMEC switch-on) and S-10 (no server cause;
  PS-FUNC-API-115 P3, fixed on source in 5i):** `round-226.md` 5f–5h; texts in `legal-226.md`.
- **PS-FUNC-API-115:** fixed on source (5i).
- **iMac #2152 R1–R7 (756–762):** fixed on source (5j): the Cloudflare intake (migration 45 corrected), strict NCMEC
  answers, claim hand-off and a truthful alert, readiness- and generation-bound reuse, incoming calls by membership,
  deletion alerts not starved, a 503 on an unreadable hold. All 8 iMac fixtures no longer reproduce.
- **Whole vitest:** 4793/4793. **Legal:** 357 bindings, `activationAllowed=false`, the r10 selection, 7 interim
  notices.
- **Release note for S-11:** live has completed 2 / alerted 2 / verified 0, so after deploy health shows
  `account_deletion` failed until the owner verifies both. Expected.
- **S-01 catalog:** `call_events.event_type` is text with no CHECK, enum or trigger, so `'call_media'` needs no
  migration.

Next items:
- **S-03 (done on source):** a new per-case state on `child_safety_cases` (migration 44), not the human-review
  outbox `child_safety_report_submissions` (left unchanged). The upload uses the in-memory original (the API can't
  open the sealed copy). S-04 passes `publiclyAvailable: true` in the match context for Cloudflare-found public
  items.
- **S-04 (done on source):** the owner portal action; Cloudflare has no detection API (cited in `round-226.md` 5d).
- **S-07/S-09:** done on source: r10 + `deletion-interim` + `cloudflare-edge-check`, grant step L10 (PG17 10/10).

Standing rules:
- No production write, deploy, variable or user email. Read-only catalog reads use the audit role
  (`docs/reports/platform-sweep-2026-10/server/evidence/catalog/ro-client.mjs`, `RORA_SWEEP_REQUIRE_AUDIT_ROLE=1`).
- PhotoDNA licence rules (Part 6 S-02) are binding.
- `[skip ci]` on intermediate pushes; full CI only on source and release heads.

## 4. PHONE / PRESERVATION STATE

- No server phone action. The phones are as at #2118/#2119: release 2.2.5 is installed in place; A16 account 30,
  iPhone account 28.
- No install before android-release / ios-release; the owner tests the phones.
- Historical unknowns stay UNKNOWN, with no replay.
- Photo312/event1917, Video323/event1928 and the closed recovery proof are untouched.
- MAIN UI TOUCHED: none. Server social delta: 0.

## 5. WHAT NOT TO REDO

- The S-01 catalog read is done (`evidence/round-226/catalog-prereq*.json`).
- Do not rewrite S-05, S-06, S-08 or S-02: cherry-pick them.
- No reset, clean or discard of the worktree. No other checkout. No daemon restart. Never use the parking files
  or `.env` secrets.
- No subagents. No time estimates.
- Report: `docs/reports/platform-sweep-2026-10/server/round-226.md`.

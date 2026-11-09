# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.9: R2.2.9 LIVE and DEPLOY-VERIFIED (phones install next)

- **Last task:** `server-verify-deploy` / exec `server-mw8xp28y-87guj`, causation `496e7eac-…` (owner backend-live
  #2335). Verdict: **deploy-verified** (bound to R). Report: `release-2-2-9-verification.md`. Evidence:
  `evidence/release-2-2-9-verification/` (catalog 66/66 in 79 audit-role queries, web, health, Railway, Vercel, log
  aggregate).
- **Live = R2.2.9 `4b679c6d`** (`server/platform-sweep-229-r`; prod-pin = R; main `b4642c05`):
  - API `3a0d981b` (rollback `9782c7b5` on `dd94c0f1`, canRollback=true per the receipt);
  - web `dpl_7zzpcjfq1ah2Pg4SR5672H6boH7e` (unchanged; it serves this client);
  - worker `8934d6d5` (unchanged);
  - no migration (05–50 as 2.2.8).
- **Operator receipt:** `evidence/release-2-2-9-application.md` at `1292cdef`. Smoke as account 30 on @rora post 3441:
  like/unlike, comment/delete, `[sweep-test]` board save/unsave then deleted, all 200 and reversed.
- **PS-FUNC-API-501: verified** (live positive paths; refused cases source + fixture only).
- 2.2.8's receipt and verification are on `server/platform-sweep-228-r` (`eab8e6bd`, `70220bc5`).

## 2. NEXT STEP

1. Both phones install R2.2.9 in place under `phones-available` (it carries the 2.2.8 client). The owner checks the
   report sheet on the phones.
2. Then `server-verify-release`: bind both install receipts to R `4b679c6d`, then the release report.
3. Owner choices: the 5-minute promoter (default stays). Portal: 3 class-A + 1 class-D held; 2 review-pending
   deletions.
4. Backlog:
   - PS-SAFE-WORKER-775, PS-FUNC-WEB-495, PS-FEAT-CALL-PUSH;
   - the feed page-boundary repeat (observation);
   - P3 log noise: `activityGuardedWrite` WARNs `…activity.weird` on the intended @rora system-author skip.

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

- No server phone action. The phones run 2.2.7 (installed in place; A16 account 30, iPhone account 28). 2.2.8 was
  never installed (held by 501); R2.2.9 is the next install.
- No install before android-release / ios-release; the owner tests the phones.
- Historical unknowns stay UNKNOWN, with no replay.
- Photo312/event1917, Video323/event1928 and the closed recovery proof are untouched.
- MAIN UI TOUCHED: none. Server social delta: 0.

## 5. WHAT NOT TO REDO

- The 2.2.9 deploy verification is done (`release-2-2-9-verification.md`); do not redo it. Next is the install
  reconciliation.
- The S-01 catalog read is done (`evidence/round-226/catalog-prereq*.json`).
- Do not rewrite S-05, S-06, S-08 or S-02: cherry-pick them.
- No reset, clean or discard of the worktree. No other checkout. No daemon restart. Never use the parking files
  or `.env` secrets.
- No subagents. No time estimates.
- Report: `docs/reports/platform-sweep-2026-10/server/round-226.md`.

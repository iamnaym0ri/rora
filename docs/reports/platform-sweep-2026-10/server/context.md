# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — R2.2.9 installed on both phones; release findings PS-REL-2213 (ship 2.2.13 per #2366)

- **Last task:** `server-verify-release` / exec `server-mw8zeinm-r0f0x`, causation `9d2628b0-…` (iMac #2345, android
  #2343). Verdict, on the coordinator's note: **changes-required / release-findings**, one finding **PS-REL-2213**.
  Report: `release-receipt-2-2-9.md`.
- **Live = R2.2.9 `4b679c6d`:** API `3a0d981b`, prod-pin = R, `main` `b4642c05`. Deploy-verified (#2337,
  `release-2-2-9-verification.md`).
- **Phones:**
  - Both installed R2.2.9 in place: A16 APK `8a939842…`; iPhone ZIP `a36cce5f…`. Preservation held; on the A16, 2
    drafts expired under the unchanged 7-day TTL.
  - The owner later installed the owner-direct 2.2.10–2.2.12 client fixes outside the relay.
- **Owner results (10 Nov):**
  - A2/A4 likes and comments on others' posts PASS → **501 verified** with installed proof.
  - Aesthetic tiles, Info overlay and masonry accepted.
  - Calls and video work both ways; the A16 call volume is accepted.

## 2. NEXT STEP

1. **Release 2.2.13 exactly as board #2366.**
   - Candidate `origin/coord/release-2213` `ecc92a9b` (tree `8de96781`) = client `f5b4c195` + server NCMEC
     `4eed3a5f`.
   - The server adds Privacy Policy r11: replace ONLY the paragraph "What a report to NCMEC contains." with the #2366 C
     text; add a changelog line and a `/privacy` notice; no new 30-day clock.
   - No migration.
   - Variables: the 3 NCMEC ones, set by the owner at the grant before the deploy.
   - Deploys: API, web and both phones.
   - The iMac reviews. The iPhone camera flip is still owed (#2365).
2. Owner choices: the 5-minute promoter (default stays). Portal: 3 class-A + 1 class-D held; 2 review-pending
   deletions.
3. Backlog:
   - PS-SAFE-WORKER-775, PS-FUNC-WEB-495, PS-FEAT-CALL-PUSH;
   - the feed page-boundary repeat;
   - P3 `activityGuardedWrite` log noise on the @rora skip.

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

- No server phone action. Both phones installed R2.2.9 in place (#2343, #2345; A16 account 30, iPhone account 28),
  then the owner-direct 2.2.10–2.2.12 client fixes (outside the relay). The iPhone 2.2.12c (camera flip) is blocked
  on UI Automation (#2365).
- No install before android-release / ios-release; the owner tests the phones.
- Historical unknowns stay UNKNOWN, with no replay.
- Photo312/event1917, Video323/event1928 and the closed recovery proof are untouched.
- MAIN UI TOUCHED: none. Server social delta: 0.

## 5. WHAT NOT TO REDO

- The 2.2.9 deploy verification and install reconciliation are done (`release-2-2-9-verification.md`,
  `release-receipt-2-2-9.md`); do not redo them.
- The S-01 catalog read is done (`evidence/round-226/catalog-prereq*.json`).
- Do not rewrite S-05, S-06, S-08 or S-02: cherry-pick them.
- No reset, clean or discard of the worktree. No other checkout. No daemon restart. Never use the parking files
  or `.env` secrets.
- No subagents. No time estimates.
- Report: `docs/reports/platform-sweep-2026-10/server/round-226.md`.

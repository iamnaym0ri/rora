# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — release 2.2.6 LIVE, installed on both phones; release-findings published for round 2.2.7

- **Task:** `server-verify-release` / exec `server-mw74ftmu-fc2kf`, causation `0b7572ad-…` (android #2205; iPhone
  #2204). Report: `release-receipt-2-2-6.md` (§5s in `round-226.md`). Evidence:
  `evidence/release-2-2-6-release-verification/`.
- **Live:** R `f8b758bf` = prod-pin; API `bb003461` (rollback `e0edeccd`); web `dpl_Bsm1i7YR…`; worker `577d7bc1`;
  migrations 05–45; L10 = r10.
- **Verified live:** 110, 113, 115, 116. Open for 2.2.7:
  - **117** (P1, server): the Aesthetic staged-create misroute;
  - **118** (P1, android + imac): video;
  - **119** (P2 feature, android): the posting island;
  - **android's 485** (P2): the stale launch screen;
  - **120** (P3, server + android): the feed-event 500 for `local:` ids.
- **Server work branch** `server/platform-sweep-226` carries this docs commit `[skip ci]`.

## 2. NEXT STEP

1. Round 2.2.7 (the MVP round), when the coordinator dispatches it. Server first: **117**. In `createAestheticPost`,
   take the text-only branch only when `meta.stagedMedia == null`, then add regression tests (keyed staged 1 and 2
   images, keyed text-only). Also **120**: a 400 for a non-numeric feed-event post id. One server-source with full
   CI.
2. android: 118 (device trace), 119 (the island), 485 (launch restore), 120 (client part), and confirming that the
   frozen Aesthetic drafts can be sent again after 117. imac: 118, 485 and 119 parity.
3. **Rollback targets (if ever needed):** API `e0edeccd-8900-422e-9cb6-0977bb8891ad` (`868614a3`); web
   `dpl_9bKbUgsGzEN8S937oeyaDy6HpXJU`; SQL 45 → 44 → 43 only to revert the schema. Never `446995f5`, `79b56524` or
   `4d2327da`.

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

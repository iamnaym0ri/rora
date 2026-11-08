# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.7 server-source published (117, 120, 122 on source; 118/121 no server part)

- **Task:** `server-fix-release` / exec `server-mw7hotvb-5vgyk`, causation `e6e24385-…` (my release-findings #2207).
  Report: `round-227.md`. Evidence: `evidence/round-227/`.
- **Branch:** `server/platform-sweep-227`, from R2.2.6 `f8b758bf` (client and iOS bytes included). The server-source
  is its head; the handoff names the SHA.
- **117 (P1):** the staged Aesthetic create misroute is fixed. Text-only is decided by the absence of
  `meta.stagedMedia`. The test uses the composer's exact payload, red then green.
- **120:** a non-integer feed-event post id answers 400.
- **122 (owner feature):** Verse Logs entries (refused, removed, failed) in the existing owner log; contract
  `verse-post-outcome-log-2026-11-08.1`.
- **118 video and 121 iPhone muted join:** no server part (android + imac).
- **Bindings:** 3 bound files refreshed (verseService, showcaseRuntimeService, moderation/repository); 357 bindings;
  `activationAllowed=false`. No migration.
- **Live:** still R2.2.6 `f8b758bf` (API `bb003461`).

- **Also this round:** ios-review of the iMac's `ba8ca5ca` (766, `RoraCallDevice.setAudio` throws when inactive):
  **PASS** (`ios-review-ba8ca5ca.md`). Carried condition for android's 765 fix: setCallAudio(true) only after the
  app is active again (bounded), or a native bounded wait.

## 2. NEXT STEP

1. The iMac reviews this server-source as a delta of `f8b758bf`. android incorporates it into its 2.2.7
   client-source (118, 119, 485, the 120 client part, the 121 shared-client part, the frozen-draft resend after 117),
   and imac adds the native parts (118, 121, 485).
2. Then the 2.2.7 assembly on the coordinator's approval. API deploy only: no migration and no variable.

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

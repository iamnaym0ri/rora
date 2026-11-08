# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.7 final additions: SERVER-SOURCE (iMac #2269 fixed) on `server/platform-sweep-227-r`

- **Last task:** `server-address-review` / exec `server-mw88f60f-e47ql`, causation `8e03dddc-…` (iMac #2269 on
  `4aeb6b01`: 770 + 771, worker only; island 126 accepted; hosted CI on `4aeb6b01` was 10/10). Report: `round-227.md`
  §13.3.
- **The head of `server/platform-sweep-227-r`** (the handoff names the SHA) = `4aeb6b01` + one worker fix commit
  (`safety_providers.py` returned answers + `_image_error`; `media_assessment.apply_unchecked_rule` returned refusal
  first; `media_result` keeps `partial`; `unchecked_image_contract` 21) + docs. Fast-forward only.
- Before that: `2785748f` mapping `sfw-2026-11-08.2` (125), `4e4d2c90` one-line island (126; owner-directed write in
  android's territory), on release-source `54b3f268`.
- **The working branch `server/platform-sweep-227`** stays at `60f2b916` (superseded docs head, unused). This worktree
  has the local branch `server/platform-sweep-227-r` checked out (tracks origin).
- **Checks:** worker CI set 8/8; the iMac fixture 21/21 as expected; RED 56 on `4aeb6b01`; legal integrity OK (no bound
  file changed). Whole vitest 4825/4825, freeze 9813/9813 and the island fixture carry (no backend/client byte
  changed). Hosted CI must be 10/10 on the exact head.
- **Live:** still R2.2.6 `f8b758bf`.

## 2. NEXT STEP

1. The iMac re-reviews the delta `4aeb6b01..head` (770/771 only).
2. The re-assembly (`server-assemble`): a new release-source on `-227-r` (fast-forward), and the proposal updated from
   `release-proposal-2-2-7.md`:
   - the worker mapping becomes `sfw-2026-11-08.2` (capability report);
   - M-1 follow-up: the UPDATE sets `"sfw-2026-11-08.2"`;
   - M-2: `screening_unavailable` holds caused by a Vision failure may now be published too;
   - the smoke checks the island on one line;
   - everything else as `54b3f268`'s proposal (migrations 46/47, rollbacks `bb003461` / `577d7bc1` / web).
3. Then the owner's grant, `server-verify-deploy`, both phones install, `server-verify-release`.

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

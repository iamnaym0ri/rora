# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.6 server part complete on source; server-source published

- **Task:** `server-fix-continue` / exec `server-mw6bkono-foxxx`, causation `46649413-ec42-4fdc-b5bd-c86fc6e157d6`.
  Brief Part 6 governs (`~/.local/state/rora-relay/briefs/PLATFORM-SWEEP-r4.md`).
- **Branch:** `server/platform-sweep-226`, from `4f7304b8` (base `c9f16887` = live `868614a3` + receipt).
- **Commits:**
  - `442a255d` S-05/06/08
  - `bb148f0e` S-02
  - `5b140fbb` S-01
  - `f36ba717` S-03
  - `bd9fce1f` m43 verify + S-04 research
  - `fcfb90b8` S-04
  - `6c7de194` ios review
  - `5b48bc48` S-07/S-09/S-10, the round's server-source (#2147; coordinator PASS)
  - `d1fb0eb1` the android binding fold (`7cffda6c`: MainShell, FeedSection, verseNav) + PS-FUNC-API-115 (#2153;
    the iMac accepted the delta in #2155)
  - `270b7815` the iMac #2152 R1–R7 fix set (#2157). The iMac accepted R3–R7 in #2159; 756 and 757 stayed open.
  - `e3a7c0f6` the 756 (R1a, R1b) + 757 (strict XML) correction (#2161). The iMac (#2163) left the last edges; the
    coordinator accepted the CI disposition for e3a7c0f6.
  - `68448e90` the last 756 (unresolved, reconcile by the same id) + 757 (identity before completion) correction
    (#2165). The iMac (#2167) accepted 757; one 756 read-failure bookkeeping edge remained.
  - `b6efd663` that edge's correction (#2169); the iMac REVIEW-PASS #2171. Android incorporated it (#2173); its
    candidate f1243f8e failed only Security Node Suites (the L1 evidence proof's sealed-facts expectation).
  - then the proof-expectation correction = the corrected server-source (task `server-contract-request` /
    `server-mw6wedc5-jc63w`; `round-226.md` 5n; the handoff names the sha)
- **The ios review of 2578550d is DONE: PASS** (#2145).

## 2. NEXT STEP

1. Wait for android's narrow incorporation of the proof correction (delta from `b6efd663`, test-only) and its all-green
   combined client-source; the iMac's delta review if routed;
   and android's final 2.2.6 client-source. The server-only head shows `source_mismatch` for the 3 folded android files by design
   (#283 pattern). The combined tree is clean.
2. **S-11 assembly** (`server-assemble`):
   - merge android's client-source + this server-source + the iMac's ios-source;
   - android's request at `7cffda6c` is folded. Re-check the request at the final client-source and fold any new
     current ≠ required entry;
   - `checkLegalRelease`;
   - the release proposal.
3. **Release proposal entries:**
   - migrations 43 (+ `.verify.sql`), 44, 45 (CORRECTED through #2167: `ea0750fe…`, rollback `8c35c5d0…`; it adds the
     `cloudflare_notice_intakes` table, so the post-apply check needs a D-066 service_role SELECT), then the
     priv-portal-dist rebuild, then the API;
   - the web deploy, then owner step **L10** (`release-2-2-6/legal-r10-notice.sql` `1315ee24…`, after the web);
   - NO variables now;
   - switch-on runbooks: PhotoDNA (uploads, pins script, 3 variables, self-check, its staged notice) and NCMEC (test
     credentials first; publish the staged PS-LEGAL-WEB-114 correction notice before production credentials);
   - grant preconditions: the owner confirms Cloudflare's CSAM tool is ON (otherwise drop `cloudflare-edge-check`);
     the owner confirms the r10 diff (`reviewedFinalDocuments` → true) and may drop `deletion-interim`;
   - live state: health shows `account_deletion` failed until the owner verifies the 2 completed items.

## 3. OPEN ITEMS / REGISTER / DECISIONS

Done on source this turn (all fixed-unverified):

| Item | Register | What |
|---|---|---|
| S-05 | PS-LEGAL-API-110 (supersedes PS-LEGAL-API-DEL-ALERT) | review-waiting deletion keeps `essential.account_deletion` failed (`deletion_review_pending`); no repeat mail; warning log |
| S-06 | PS-DEL-API-112 | outreach draft creator classified as anonymise |
| S-08 | PS-LEGAL-API-111 | a held account is hidden from search, profile, `/pullUser` and friend requests |
| S-02 | (feature) | PhotoDNA matcher OFF by default; migration 43 bucket (sensitive, pre-approved, PG17 7/7) |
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

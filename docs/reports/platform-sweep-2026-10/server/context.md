# Server context — PLATFORM-SWEEP r4 (round 2.2.6)

## 1. RESUME HERE — round 2.2.6 server-fix; branch server/platform-sweep-226 pushed

- **Task:** `server-fix` / exec `server-mw68xwln-w8qnd`, attempt a4 (the owner reloaded the SSH agent).
  Causation `4218fbc1-8308-452b-8c8f-d98d6aca1953` (owner fix-plan #2123). Brief Part 6 governs
  (`~/.local/state/rora-relay/briefs/PLATFORM-SWEEP-r4.md`).
- **Branch:** `server/platform-sweep-226`, from `4f7304b8` (android's owner-passed UI round; base `c9f16887` =
  live `868614a3` + receipt). The worktree is on it. `local/s226-pre` is the old local branch, now superseded:
  never push it.
- **Commits:**
  - `442a255d` S-05 + S-06 + S-08 + 4 binding refreshes
  - `bb148f0e` S-02 PhotoDNA + migration 43
  - `22db486b` / `a6a1b3de` docs
  - the S-01 commit, then this docs commit (the handoff names the head)
- **Last handoffs:**
  - #2132 `blocked` (a3; SSH)
  - #2134 `blocked` for the ios review (`server-mw69h0k0-z2bv2`, ios-source `2578550d`)
  - this turn: `server-work`
- **The ios review is still owed:** its retry runs as its own task. Scope: the native delta
  `1a915ab0..2578550d`. Check bridge-name parity with android `992c462c` (`setIncomingRing({active,maxMs})`,
  `setCallAudio`); system permission first; WKWebView capture granted only for Rora's origin; usage strings;
  no new background mode or entitlement; iPhone only; the privacy manifest.

## 2. NEXT STEP

1. **S-03** NCMEC reporter OFF.
2. **S-04** Cloudflare intake: research and cite first.
3. **S-07/S-09** legal (route decided: an r10 correction revision, see `round-226.md` section 8).
4. **S-10** only if found.
5. **server-source** with full CI once the server part is complete.
6. Fold android's cumulative `legal-binding-request.json` (android/platform-sweep-226) at the server-source.

## 3. OPEN ITEMS / REGISTER / DECISIONS

Done on source this turn (all fixed-unverified):

| Item | Register | What |
|---|---|---|
| S-05 | PS-LEGAL-API-110 (supersedes PS-LEGAL-API-DEL-ALERT) | review-waiting deletion keeps `essential.account_deletion` failed (`deletion_review_pending`); no repeat mail; warning log |
| S-06 | PS-DEL-API-112 | outreach draft creator classified as anonymise |
| S-08 | PS-LEGAL-API-111 | a held account is hidden from search, profile, `/pullUser` and friend requests |
| S-02 | (feature) | PhotoDNA matcher OFF by default; migration 43 bucket (sensitive, pre-approved, PG17 7/7) |
| S-01 | (accepted as owner) | `GET /calls/incoming`, `createCall` `video` (`call_media`) and the `verseName` card; contract `call-incoming-226.json` + 6 route tests |

- **Whole vitest:** 4723/4723 on the combined head. **Legal:** 357 bindings, `activationAllowed=false`.
- **Release note for S-11:** live has completed 2 / alerted 2 / verified 0, so after deploy health shows
  `account_deletion` failed until the owner verifies both. Expected.
- **S-01 catalog:** `call_events.event_type` is text with no CHECK, enum or trigger, so `'call_media'` needs no
  migration.

Next items:
- **S-03:** reuse `child_safety_report_submissions` (live: 0 rows; states submitted / finished / retracted /
  unknown) and `moderationArch/childSafety/childSafetyReportingService.js`. The variables are
  `NCMEC_CYBERTIP_USERNAME`, `NCMEC_CYBERTIP_PASSWORD`, `NCMEC_CYBERTIP_ENVIRONMENT`. It is OFF when unset, and the
  manual reporter stays as today. Mark it "unverified against NCMEC". Evidence is sealed to the owner's offline
  key; the brief says to decrypt in memory for upload.
- **S-04:** confirm from Cloudflare docs whether the CSAM-tool detections are exposed by webhook or API. If not,
  build a portal action, "Cloudflare CSAM notice".
- **S-07/S-09:** the deletion wording ("beta: manual processing", r9 p10/t16) and the Cloudflare line. The
  PhotoDNA text is staged, not active. Changing noticed r9 changes its hashes; ask the coordinator for the route.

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

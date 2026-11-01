# SWEEP-SOCIAL ledger: server

The server role performs no phone or account social actions. The portal pass's own actions are logged here.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 28 Oct | sweep portal account (admin) | portal login, read-only views (reports, held media, cases, appeals, audit), logout | none (no decision, no release, no report change) | — | Nothing to reverse: the session was signed out and the audit trail shows the login and logout (`evidence/catalog/portal-audit-check-results.json`) |
| 29 Oct 02:21:33Z | sweep portal account (admin) | portal login (one session, TOTP generated locally, never printed) | — | — | Session signed out at 02:21:40Z (logout 200) |
| 29 Oct 02:21:36Z | sweep portal account (admin) | triage, then **soft-hide** (reason spam, `[sweep-test]` note) | report `7b819c68-2ede-4e19-b566-132a852236f9` (28 reported 30's DM) | `main_dm_message:336` (owner 30) | **Restored** at 02:21:37Z: visible/clean (audit `content_soft_hidden`, `content_restored`; moderation events `soft_hidden`, `restored`). Residue: the state row keeps reason code `spam` while visible/clean |
| 29 Oct 02:21:37Z | sweep portal account (admin) | **closed** the report (decide keep → `resolved_no_action`) | report `7b819c68-…` | — | Closure is the intended end state (audit `report_resolved`) |
| 29 Oct 02:21:39Z | sweep portal account (admin) | triage, then **soft-hide** (reason spam, `[sweep-test]` note) | report `6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` (30 reported 28's DM) | `main_dm_message:337` (owner 28) | **Restored** at 02:21:40Z: visible/clean (audit and moderation events as above). Same residue |
| 29 Oct 02:21:40Z | sweep portal account (admin) | **closed** the report (decide keep → `resolved_no_action`) | report `6d6a1ae2-…` | — | Closure is the intended end state (audit `report_resolved`) |

**Portal action pass, 29 Oct:**
- **Scope:** both SWEEP-SOCIAL test reports only. The read-only preflight confirmed that reporter and subject owner are both in {28, 30}; the only other open report (6 Oct) was not touched, and it is still the one open report.
- **Appeal path:** an appeal can be filed only by the content owner from the app (`POST /moderation/appeal`). The portal can only uphold or overturn one, and no appeal existed for either subject. The server never acts as a user, so the appeal step was not exercised. Exercising it needs an owner-account appeal from a phone, then a portal overturn.
- **Evidence:**
  - `evidence/portal/portal-action-pass.mjs` and `portal-action-pass-output.json`;
  - `evidence/catalog/portal-pass-preflight.mjs` with its results;
  - `evidence/catalog/portal-pass-postcheck.mjs` with its results.

  All reads ran in BEGIN TRANSACTION READ ONLY.
- **The phones may now unsend DMs 336 and 337.**

**Ledger reversal proof (29 Oct, read-only; `evidence/catalog/ledger-reversal-proof.mjs` and its results):**
- the sweep account opened 2 portal sessions since 28 Oct, and 0 are open now;
- the audit trail holds `login` 2, `logout` 2, `content_soft_hidden` 2, `content_restored` 2 and `report_resolved` 2, exactly the rows above;
- DMs 336 and 337 are `visible`/`clean`, and 0 subjects are left non-visible by the sweep account;
- both test reports are `resolved_no_action`;
- the only open report is the untouched 6 Oct one.

**Balance: every server action is reversed or at its intended end state.** Residue: reason code `spam` on the two state rows, and append-only audit history.

## Release 2 smoke (31 Oct 2026, owner grant step 9)

Detail and proofs: `evidence/release-2-application.md` §6 and §8. Account: the designated test account mr.test (50), through a minted session (dropped after each attempt), in Verses it owns where it is the only active member; visibility private. No other person is a member or a viewer.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 31 Oct 20:51:09–11 | sweep portal account (admin) | portal login, read-only screens, logout | none | — | Signed out (logout 200) |
| 31 Oct 20:51:25–30 | 50 | post with a generated MP4 (attempt 1) | Verse 230 (Showcase) | none: refused 409 `SHOWCASE_TYPED_MUTATION_REQUIRED` | Nothing posted. Staged upload + cover part left to the cleaner (private, expire 1 Nov 20:51Z) |
| 31 Oct 20:52:26–28 | 50 | the same MP4 again (attempt 2) | Verse 293 (channel_hub) | none: refused 400 `media_upload_transient` (finding F2) | Nothing posted. Staged upload left to the cleaner (expires 1 Nov 20:52Z) |
| 31 Oct 20:53:23–21:08:34 | 50 | post with a fresh generated MP4 + colour-square cover (attempt 3) | Verse 293 | post 3490, held after screening (finding F1) | **Deleted** 21:08:33 (DELETE 200, then GET 404). Residue: the post's moderation state row (`soft_hidden`/`pending_review`) and its stages (expire 1 Nov 20:53Z) |

**Balance:** no post or message remains; every session was dropped and the portal session signed out.

## Release 2.1 smoke (1 Nov 2026, owner grant step 6)

Detail and proofs: `evidence/release-2-1-application.md` §6.
- **Account:** the designated test account mr.test (50), through a minted session (dropped after), in its private Verse 293, where it is the only member; visibility private. No other person is a member or a viewer.
- **Media:** generated only: a test pattern with a colour-square cover, bytes `427647d2…`.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 1 Nov 00:15:28–00:15:52 | 50 | post with a generated MP4 + cover (S2, F1) | Verse 293 | post 3492, auto-released (job 105) | **Deleted** 00:16:07 (DELETE 200, then GET 404) |
| 1 Nov 00:15:53–00:16:07 | 50 | the same MP4 bytes again (S3, F2) | Verse 293 | post 3493, auto-released (job 106) | **Deleted** 00:16:09 (DELETE 200, then GET 404) |

**Balance:** no post remains, and the session was dropped at 00:16:10.

Residue:
- the two posts' moderation state rows (`visible`/`clean`, with no post behind them);
- their staged uploads and part stages, which expire through the cleaner (24 h).

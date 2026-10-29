# Android SWEEP-SOCIAL ledger

Checkpoint4 completed: account30→28 only, existing direct thread2 verified by read-only counterpart ID, unread0, empty composer. One tagged message335 sent, edited, then unsent for everyone. Reopened thread showed no335/tagged text and returned to40 visible messages. No Main feed post or other counterparty. The four original drafts are unchanged; one **empty** composer envelope remains, disclosed below. No outstanding own test content observed; final ledger reconciliation must retain this bookkeeping exception.

| Time UTC (2026-10-29) | Account | Action | Target / content ID | Reversal and proof |
|---|---|---|---|---|
|00:02:10.623Z|30→28|One Send: `[sweep-test] Android DM audit 20261029.`|Existing DM thread2, message335|Reopened and observed nonpending/nonfailed; then unsent below|
|00:05:31.123Z|30|Edit own message, Save edit|335; `[sweep-test] Android DM  Edited.audit 20261029.`|Edited marker/text retained after reopening; then unsent below|
|00:06:50.528Z|30|Confirm Unsend for everyone|335 only|Absent immediately and after reopening00:07:45Z; tagged text absent, composer empty, count41→40. Sender UI proof; no production DB or peer receipt claim|
|00:11:32–00:11:34Z|30/device|Final preservation, Main Feed→HOME, lock release|Four original rows unchanged; zero actions|One new `draft:message:main:2` has empty text/reply/files, selection0, gifHintfalse. Journal and localStorage recovery mirror differ only by this envelope. No UI discard available; no direct storage mutation. Session/CSRF hashes unchanged; only Pexels `__cf_bm` cookie changed|

Checkpoint4 evidence: evidence/core/phone-actions.jsonl, preservation-comparison.json, observations.md. No call/video, follow, report, reaction, media upload or edit to existing content. An owner-device push may have resulted; no push/badge receipt was collected. Normal visit/read/telemetry and delivered notification history are not erased. No residual own test message/draft text or attachment remains; **do not claim exact journal restoration or a four-row final journal**. Final count is five drafts, of which one is the empty envelope; zero pending actions. Launcher and keyboard state restored, forwards empty, lock released. No settings changed; TalkBack's prior owner-approved deferral carries.

Phase 1, account 30 only; counterparties may only be account 28. No actions performed in android-start. The A16 was absent from adb at the fresh status read. No test content, setting changes, reports, follows, messages, reactions or uploads exist from this turn. Cleanup balance: zero; final Phase 1 cleanup remains required after later actions.

| Time UTC | Account | Action | Target / content ID | Reversal and proof |
|---|---|---|---|---|
| 2026-10-28T22:54:54.092Z | Unverified this turn | Read-only device availability check | A16 absent; no device interaction | None required |
| 2026-10-28T23:11:19Z–23:20:49Z | 30; current username mr.jj | Read-only preservation, navigation, feedback form open/close, deletion confirmation open/Cancel | Existing BroadR → Main → Settings; no content ID or submission | Four drafts/zero actions and journal/cookie/localStorage hashes unchanged; HOME restored; lock released and forwards empty. evidence/store/phone-observations.md |

Checkpoint2 delta: **zero social mutations, zero setting changes, zero test content, zero reversals owed**. Navigation can cause ordinary application reads/telemetry; it is not a social test publication or authority to erase existing records. No account/provider/session/password change, no logout, no network change. Final Phase1 cleanup proof remains required after later SWEEP-SOCIAL work.

Checkpoint3 completed:

| Time UTC | Account | Action | Target / content ID | Reversal and proof |
|---|---|---|---|---|
| 2026-10-28T23:35–23:37:23.908Z |30| Existing BroadR→CP→Content and identity→new empty composer. Typed tagged title/body, Private visibility, discussion enabled; one Publish work tap | `[sweep-test] Android Reader 20261028`; no content ID returned, no media | Refused with “That change could not be sent. Try again.” No resend. Source/isolated fixture show conflicting keys rejected before create (406). This is a failed action, not publication proof |
| 2026-10-28T23:40:55–23:41:07Z |30| Cancel→Discard draft | Only this new tagged draft | Exact four original rows and journal54b653cb… restored; no tagged text in returned CP view. preservation-after-draft-cleanup.json |
| 2026-10-28T23:41–23:45:58Z | Device setting, no account mutation | TalkBack on attempt; call permission denied; owner approved deferral. Maximum standard font2.0 sample | TalkBack initially off; font initially1.0; no CP setting changed | TalkBack off/null services, accessibility_enabled0, font1.0 restored; settings-restored.json. TalkBack DEFERRED, not passed |

Checkpoint3 balance: **zero own test drafts/actions/content remaining**. No successful post, DM, follow, reaction, report, invite or upload. No counterparty used. Normal entry telemetry may record visiting the existing Verse; no attempt to delete legitimate activity/history. Source/fixture reasoning supports pre-create refusal; no production DB write/read performed by Android. Final preservation comparison proves session cookie, all original journal rows and localStorage equal. CSRF cookie rotated across font-scale recreation; values never printed. Phone returned to launcher23:46:43Z, lock released, forwards empty. Final Phase1 cleanup still needs to include future actions.

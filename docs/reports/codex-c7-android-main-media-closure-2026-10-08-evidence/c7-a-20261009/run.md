# C7-A Android live execution — 9 October 2026 UTC

Active window explicitly opened by owner START C7-A. Runtime stays pinned to R `b4642c052118e47f296f9373b494e0deb673d1ae`, revision 1, C `f489267a4a880f18618bd6e473f41e50339fa352`, frontend tree `14320df2d48c44f0146a0b50c8f455eda3e13c1e`. A16 pr-10 / account 30 / existing signer and data retained. This is an execution log, not a completion or beta-readiness claim.

## Entry checks

- One server-ref fetch at entry: `5444be0d7e90c73eae5df18fc12ded1098f0d204`. Saved published live receipt; exact identities, current/non-superseded revision 1 and no active change validated. API, dispatcher and website name R; worker remains the unchanged baseline.
- Fresh health 200/ok/R; Supabase, session store and Redis healthy. Exact installed APK SHA matches the accepted installation receipt. No build/install or repeated baseline suite.
- Native `/me` 200/account 30, own profile, no conversation open, online, notifications enabled. Loaded entry matches pr-10. Session fingerprint and two draft-value hashes retained in metadata evidence; no action rows. No message send observed. Temporary CDP forward removed.
- Clock sampling recorded in `fresh-check.json`; Date header and device clock have one-second resolution. Do not infer sub-second delivery order solely from laptop notification polling.
- Wi-Fi and mobile data both initially enabled; airplane mode off. No network setting changed at entry.
- Fresh-check script initially rejected Android's valid `~~` package-directory prefix. Allowed `~` in its path validation and reran the lightweight check successfully. Harness-only correction; no product defect or installation action.

## A7 sequence

- Native watcher actually ready **2026-10-09T02:26:34.020Z**, zero baseline notifications, ten-minute bounded run, 500 ms polls. Launcher confirmed top activity after Home.
- Owner was cued to send only the agreed harmless photo from website account 54 to account 30/thread 210, `[8B test] C7-A photo`; recipient conversation closed elsewhere, A16 untouched. Acceptance/message ID/operation prefix/release UTC requested through owner/server observer before interpreting results.
- Final bounded-attempt state: watcher ended **2026-10-09T02:36:34.164Z**, deadline, **827 polls**, no baseline records and no new/updated records. No owner website acceptance confirmation or accepted message/operation identifier was received. **A7 delivery is INCONCLUSIVE**, not failed. Photo/video acceptance, tap and remaining ordered cases are **NOT RUN**. The first send cue has expired; no automatic restart or send replay.
- Read-only Android `zen_mode` check returned 0 (Do Not Disturb off). R's native implementation uses a conversation notification ID and `setOnlyAlertOnce`/quiet updates; notification-update count alone is not message cardinality. Server accepted-message/release/push evidence remains required.

## Remaining case ledger

| Case | Current result | Required evidence |
|---|---|---|
| A7 Android photo/video | NOT RUN / inconclusive capture | Accepted 54→30 IDs/times; server release/push; native presentation; tap route; recipient visibility |
| Live F-MW2 labels | NOT RUN | Checking label after real conversation refresh; genuine review label remains distinct |
| Combined recovery/F-MW1/F-I1/F-I2 | NOT RUN | Real tap row count, one accepted operation, text during pending media, offline reconnect, kept file re-pick identity and caption |
| Offline cold startup | NOT RUN | Offline shell/recovery and online resumption without account change; restore connectivity |
| Back/shared Verse return | NOT RUN | Real navigation/back, row anchor/offset/loaded count |
| Inbox swipe | NOT RUN | Bounded native empty/loading section transitions |
| Camera/picker return | NOT RUN | Actual camera capture/return through process death; cancel/deny/allow scope |
| Accessibility | NOT RUN | Owner TalkBack focus/activation on launcher/menu/Exit Verse/inbox |
| Call | NOT RUN | Owner-relayed iPhone counterpart, answer/audio/end |
| Private video/export | NOT RUN | Playback/seek and actual exported file exists and opens |
| Edit UI/down button | NOT RUN | Physical UI observations on controlled own test content |

Historical A1 and iPhone A7 remain closed; they are not rerun. Privileged moderation, exact-session changes and A4/A8/A9 remain C7-S. No account switching.

## Collector changes during execution

Auditing the existing media helper before using it found operation IDs were shortened in `op` but still present in the recorded request path. Request paths now replace that segment with `<operation>` while retaining the eight-character correlation prefix. This changes evidence tooling only; installed/live source remains exact R.

Verification: helper syntax passed, and an in-memory operation/cancel event check proves both paths omit the full ID while keeping its prefix. The same check compares fresh session/draft hashes against the accepted installation evidence; both match. Its initial relative import pointed one directory too high; correcting the import allowed the check to run. No device was accessed by that verification.

## Handoff and cleanup

The collector exited successfully at its deadline. Fresh final reads confirm Launcher is still top activity, all initial connectivity settings are unchanged, and no ADB forward remains. No settings restoration was needed because none were changed. No test send, account switch, camera/call/moderation action, force-stop or installation was performed by Android in this attempt. The installed/live R baseline is unchanged.

The owner-dependent first step is unresolved. Confirm whether the website photo was sent. If accepted, supply the existing ID/operation prefix and UTC acceptance/release evidence; **do not repeat that send**. If unsent, arm a fresh bounded watcher and give a new readiness cue before the photo. Short video follows separately. The remaining phone cases retain their prepared order and have not been represented as passes. The coordinator's C7-A authorization remains recorded; the watcher deadline does not mean the owner sent PAUSE or END.

One handoff-boundary server fetch retained `5444be0d7e90c73eae5df18fc12ded1098f0d204`; current live receipt remains pinned revision 1. No polling loop. Machine-readable checkpoint is `docs/mobile/product-readiness/c7-2026-10-08/android-c7-a.json`.

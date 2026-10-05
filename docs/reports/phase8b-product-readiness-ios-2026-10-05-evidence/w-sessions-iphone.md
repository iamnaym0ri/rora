# iPhone physical windows W-I, W-S, W-M — runnable scripts (iOS track, 2026-10-05)

Status: prepared, not run. Each window needs the coordinator's reservation and the owner; the iMac lead controls the
iPhone; Android automation and server changes pause for the window (brief §5). Drafted from
`roraDev/2026-10-05-phase8b-main-closure-ios/iphone-owner-sessions.md` with the brief's corrections (§5, §10.4), marked
**[Cn]** where applied. Contract sources: notification r5 (`docs/mobile/phase8b-notification-contract-v2.md`), inbox r2
(`docs/mobile/main-inbox-v2-contract-2026-10-05.md`), profile posts r1 (`docs/mobile/main-profile-posts-contract-2026-10-05.md`),
attachments (`docs/reports/phase8b-main-acceptance-attachment-contract-2026-10-05.md`), server code at the deployed SHA.

Accounts: iPhone **28 `iamnaym0ri`**; A16 **30 `mr.jj`** (display name "hack3r"). Every cue text starts `[8B test]`.
Actors: **[iMac]** lead automation (Web Inspector, devicectl, accessibility-audit session, read-only GETs);
**[Owner]** hands on the iPhone; **[A16-O]** owner typing on the A16 (Android automation paused); **[Srv]** server
correlation/actions requested through the owner/coordinator (no peer work orders).

Build for the windows: the installed candidate at the time (now `mcc0n1` = 939c501a = C0 + iOS 01a5e36c, which already
carries D4b/D4c/D5; C1 when published). A Debug build is needed for Web Inspector evidence; the Release archive of the
same source is checked separately (no Web Inspector in Release).

## 0. Corrections applied

| Tag | Correction |
|---|---|
| C1 | No logout, session end, account switch or **any read** (iPhone, website, inbox action) during a 10-minute re-alert wait |
| C2 | Hidden previews: only "Rora" + the count placeholder ("You have N new messages"), never a name. iOS may still draw the communication-notification picture (round 3 observation): record it as owner decision U3, not a failure |
| C3 | Loading the inbox reads nothing: evidence is read-only `GET /rora/main/inbox/v2` snapshots. Read / Read all / Dismiss / Ack are explicit contract actions (v2 Read and Read all DO advance the requester's DM watermark) and are not used in W-I |
| C4 | No fallback mock described as live: the enrichment fallback counts as live only when the network condition is validated (Q7); otherwise it is recorded as fixture tier |
| C5 | Offline = Airplane Mode with Wi-Fi verified off (and no Mac Internet Sharing); never the DVT loss profile, which let requests through in I-0 |
| C6 | Before judging a silent first alert: ring/silent switch, alert volume, Focus, Attention Aware, Rora's Sounds toggle, and the server's `s`/attempt for that push |
| C7 | Record UTC bounds, controller, installed source/artifacts, backend SHA (from server-status.json at the window), accounts, binding revisions, planned cues |
| C8 | Restore Auto-Lock, Focus, volume, previews, text size, Reduce Motion, permissions, accounts; clean only identified fixtures |
| C9 | Remind the owner once about the unsent "Shared from Rora" Mail compose (S4 hand-off, 18:39:45Z) |
| C10 | Logout-then-login, and the website's end-this-session, detach the binding first: neither is a replacement of a still-existing binding (W-S §4) |
| C11 | Until a C with the v2 inbox client is installed, "one row per conversation" is checkable only through the v2 API |
| C12 | The iMac's probes must not change native notification state: **no `RoraDevice.notificationBindingStatus()` from probes** (it forgets the open-conversation key and clears on `revoked`); it runs only where the app itself would run it (W-S) |

## 1. Tools (iMac)

- Web Inspector: `tooling/wi.py '<async JS body>'` (Rora in front, phone unlocked, Debug build).
- Launch / relaunch: `xcrun devicectl device process launch [--terminate-existing] --device <coredevice-id> com.rorasocial.app`.
  Launch resumes the last route: run Q1 first and stop if it is inside a conversation that must stay unread.
- System settings the iMac can hold without touching the phone: `pymobiledevice3 developer accessibility settings set
  DYNAMIC_TYPE <k/11>` / `REDUCE_MOTION True`, kept while the process lives (`sleep N | … set …` in the background),
  reverted by the phone when it ends. Record `settings show` first. Never `settings reset`.
- Device log (the extension's one line per push, `notification: <outcome>`; no identity, key or URL in it):
  `pymobiledevice3 syslog live --subsystem com.rorasocial.app.notifications --category service --label --format json -o <file>`.
  Outcomes: `dm details, picture|icon|plain`, `group details, …`, `generic, silent: read elsewhere`,
  `generic: details <status>|unanswered`, `generic: out of time`, `generic: credential expired`,
  `minimal: credential revoked`, `minimal: not authorized for this account`, `minimal: cleared …`.

Read-only probes (all GET; never print tokens, cursors, session ids or message bodies):

```js
// Q1 state (no native side effect) [C12]
const g=async u=>{try{const r=await fetch('https://api.rorasocial.com'+u,{credentials:'include',cache:'no-store'});return{s:r.status,j:await r.json().catch(()=>null)}}catch(e){return{s:0,e:String(e)}}};
const b=await g('/rora/main/push/badge');
const d=await Capacitor.Plugins.PushNotifications.getDeliveredNotifications().catch(()=>({notifications:[]}));
const caps=await Capacitor.Plugins.RoraDevice.notificationCapabilities().catch(e=>String(e));
return{at:new Date().toISOString(),path:location.pathname+location.search,vis:document.visibilityState,
 owner:(JSON.parse(localStorage.getItem('rora.push.notificationOwner.v1')||'null')||{}).account??null,
 serverBadge:b.j,delivered:d.notifications.length,caps};
// Q2 inbox v2 + counts + Messages rail (contract r2) [C3]
const v=await g('/rora/main/inbox/v2?filter=all&limit=100'),c=await g('/rora/main/inbox/v2/unread-count'),m=await g('/rora/main/messages/unread-summary');
const ev=(v.j&&v.j.events)||[],dm=ev.filter(e=>e.itemKind==='conversation');
return{at:new Date().toISOString(),v2:v.s,account:v.j&&v.j.account,rows:ev.length,dupIds:ev.length-new Set(ev.map(e=>e.id)).size,
 dm:dm.map(e=>({id:e.id,unread:e.unreadCount,label:e.countLabel,status:e.status,ack:e.acknowledged,user:e.actor_username,
 title:e.conversation&&e.conversation.title,pic:e.conversation&&e.conversation.avatar?'ref':null,body:e.body_preview,msg:e.message})),
 counts:v.j&&v.j.counts,v2count:c.j,rail:m.j};
// Q4 one thread, counts only: T = threadId from Q2's nav_target
// GET /rora/main/messages/threads/:T?limit=40 -> {n, composite: nextBefore includes '|', cue occurrences}
// Q5 sessions (ids redacted): GET /rora/main/account/sessions
// Q7 connectivity: time GET /rora/main/push/badge; record navigator.onLine and reached/failed
```

## 2. Preflight (every window) [C7][C12]

1. Gate: the coordinator's reservation; `git fetch origin`; server-status.json shows the deployment hold and
   android-status.json shows A16 automation paused. If either is missing, do independent work instead (brief §5).
2. Header in ios-status.json `testWindow`: UTC start, controller, installed build tag, source SHA, App/NSE/index.html
   hashes and web manifest, backend SHA, accounts 28/30, binding revisions ([Srv]), planned cues.
3. Start the device-log capture. Q1, Q2. Record B0 = `/push/badge.badge`, U = the 28↔30 `dm:` row's `unreadCount`,
   and `accessibility settings show`.
4. [Owner, 2 min] report then set [C6]: Focus off; ring switch on (no orange); Ringtone and Alerts ≈ 50 %;
   Attention Aware Features noted (do not look at the phone at alert moments); Auto-Lock value; Show Previews (global and
   Rora); Rora: Allow, Lock Screen, Notification Centre, Banners, Sounds, Badges on, Scheduled Summary off.

## 3. W-I — alerts, counts, taps, suppression, re-alert, privacy, offline (≈ 45 min)

Contract: a run is incoming messages after the read mark, chained while each is < 10 min after the previous; the first
of a run is `s:"1"` (sound, active, priority 10), later ones `s:"0"` (passive); exactly 10 min starts a new alert.
Locked/payload text "Rora / You have N new messages"; category `rora.conversation.n1…n9|n9plus`, re-set by the
extension from current `unread`; unlocked: title = conversation title, body "sent you N new messages". Badge =
`/push/badge` (messages + inbox), expected B0 + U.

| # | Who | Action | Expected | Evidence |
|---|---|---|---|---|
| S | [iMac] | Q1/Q2; route to `/main/feed` (no conversation open) | U = 0, badge = B0, no website tab open on the DM | Q1, Q2 |
| 1 | [Owner] lock, face up; [A16-O] `[8B test] W-I 1 first` | first alert | [Srv] attempt 1 `s:1` `n:1`; **sound + wake**, "Rora / You have 1 new message", no name [C2]; extension `dm details, picture` (or `icon`); badge B0+1. Silent → check C6 before judging | owner, NSE line, [Srv] |
| 2 | [A16-O] within 60 s `W-I 2 quiet` | quiet update | `s:0`, no sound, same entry "You have 2 new messages", badge B0+2 | owner, NSE |
| 3 | [Owner] unlock, do not open Rora | unlocked privacy | title "hack3r" + "sent you 2 new messages"; never message text | owner |
| 4 | [Owner] tap it (warm) | warm tap, read here | Rora opens in the conversation; entry removed; badge B0 | Q1 path, delivered 0, Q2 U = 0 |
| 5 | [Owner] stay in the conversation; [A16-O] `W-I 3 open` | open-thread suppression | no banner, no sound; the message appears in the thread. **No Q1 during this step** [C12] | owner |
| 6 | [iMac] route to `/main/feed`; [A16-O] `W-I 4 feed` | foreground, other screen | banner; sound iff `s:1` | owner, [Srv] `s` |
| 7 | [iMac] terminate Rora; [Owner] lock; [A16-O] `W-I 5 cold`; [Owner] unlock, tap it | cold tap (settles U1) | cold start lands in the conversation; U = 0 after. If it lands on Feed: U1 confirmed → native forward of `connectionOptions.notificationResponse` (iOS-owned repair) | Q1 path, Q2 |
| 8 | [iMac] route to `/main/feed`; [Owner] lock; DM not opened until step 14 [C1]; [A16-O] ten cues `W-I 6 1`…`10` | 9+ and badge | first `s:1`, rest quiet; locked "You have 9+ new messages" (`n9plus`); icon badge B0+10 = `/push/badge` | owner, NSE, [Srv] |
| 8a | [Owner] unlock without tapping; [iMac] Q1 (path must be Feed) + Q2; with a v2-UI build also open the inbox overlay (load only) | one row, no read [C3][C11] | exactly one `dm:` row, `unreadCount 10`, `countLabel "9+"`, `@mr.jj · 9+ new messages`, `body_preview null`, `dupIds 0`; `counts.messages` includes 10; inbox UI (v2 build) shows one row "9+" with name and picture; nothing read (Q2 again: unchanged) | Q2 ×2, screenshot |
| — | quiet period from the 10th message's server time; go at +11:00 [C1] | — | no message to 28; nobody opens the DM anywhere; no logout/session change; no inbox action; GET probes only; Rora stays on Feed | [Srv] time of msg 10 |
| 9 | [Owner] locked; [A16-O] at +11:00 `W-I 7 again` | real 10-min re-alert | `s:1` again with 10 unread: **sound + wake**; `n9plus`; badge B0+11 | owner, [Srv] gap ≥ 10 min |
| 10 | [Owner] on a computer: rorasocial.com as 28, open the DM, close it; [iMac] Q2; then [A16-O] `W-I 8 after-read` | read elsewhere, re-alert | after the read: no change on the phone (no read push); Q2 same `dm:` id, `unreadCount 0`. After the cue: new run `s:1`, sound, "You have 1 new message", replaces the old entry (same thread-id); Q2 same id, `unreadCount 1`, label "1"; badge B0+1 | owner, Q2 ×2, [Srv] |
| 11 | [Owner] Show Previews: Never (note values); lock; [A16-O] `W-I 9 hidden`; check locked and unlocked; restore previews | hidden previews [C2] | "Rora" + "You have 2 new messages" only, locked and unlocked; picture may show (U3) | owner, NSE |
| 12 | [Owner] Developer > Network Link Conditioner, a high-latency profile; [iMac] Q7 ×3 | enrichment fallback [C4] | run only if Q7 shows > 4 s and pushes still arrive: [A16-O] `W-I 10 slow` → `generic: details unanswered` or `generic: out of time`, payload text, count-free category. Otherwise: NOT RUN live (condition not validated), fixture tier only. NLC off; Q7 < 1 s | Q7, NSE |
| 13 | [iMac] Mac Internet Sharing off; [Owner] Airplane Mode on, Wi-Fi off; [iMac] Q7 must fail; [Owner] Feed, a profile, the DM, send `[8B test] W-I 11 offline`; then Airplane off, Wi-Fi on; [iMac] Q7 ok, Q4 | offline [C5] | offline: content kept, message pending/not sent, A16 gets nothing; online: sent **once** (A16 once; Q4 one occurrence) | Q7 ×2, Q4, owner + A16 |
| 14 | [Owner/iMac] DM open, at the bottom; Q1/Q2 | final read | badge B0; delivered 0; U = 0 | Q1, Q2 |

End: UTC end, stop captures, scan for personal data before saving. [Srv] per cue: event id, attempt, accepted time,
`s`, `n`, category, level, `b`, display/avatar status; confirmation of no other traffic or rollout in the window.

## 4. W-S — sessions and binding replacement (≈ 25 min; never inside a W-I quiet period) [C1][C10]

Preflight as §2, plus Q5 to name the iPhone session (device and created time, ids redacted) and [Srv] the iPhone row's
revision, attached time and session. Server behaviour (code at the deployed SHA): `DELETE /rora/main/account/sessions/:id`
and logout **detach** the installation (reason `session_revoked` / logout); a binding **moves** to another account only
through `transferOnce`, when its named session has ended without a detach (expired, ended in the store, or replaced by a
new sign-in); a still-live holder gives 409 `token_in_use` (`backend-logic/pushArch/pushRegistrationService.js`).

| # | Who | Action | Expected | Evidence |
|---|---|---|---|---|
| 1a | [Owner] website as 28 → Settings › Sessions & Password → end **only** the named iPhone session | end exactly this session | that session deleted and its installation detached (`session_revoked`), rev +1, display credential revoked | [Srv] detach time/reason/rev |
| 1b | [A16-O] `W-S 1 revoked`, iPhone locked | no fresh dispatch | nothing new on the iPhone; only a push handed to APNs before the detach may show, as minimal ("Rora / You have new messages", no badge/sound; `minimal: credential revoked`). A push accepted after the detach = server defect | owner, NSE, [Srv] accepted vs detach |
| 1c | [Owner] open Rora | session end handling | 401/440 → sign-in; the app's own binding check reads `revoked` → native clear: badge 0, Rora entries removed | owner badge, Q1 after sign-in |
| 1d | [Owner] sign in as 28 | re-attach | registration 201, binding active, rev +1 | Q1, [Srv] |
| 2a | [Owner] Settings › Log out (the phone menu has no Log out since Android 7c71eb67, owner decision) | ordinary logout | session deleted + installation detached in one transaction; native clear | [Srv] rev +1 |
| 2b | [A16-O] `W-S 2 logged-out` | logged-out silence | nothing on the iPhone; icon badge 0 | owner, [Srv] |
| 2c | [Owner] sign in as 28 | restore | 201, active | Q1 |
| 4a | [iMac] "go"; [Srv] ends exactly the named iPhone session **in the session store only** (no logout, no revoke flow, no detach) — the state of a session that expired | session ended, binding still attached | [Srv] binding row still attached to 28, same rev; the iPhone's next API call answers 440/401; the app shows sign-in; the app's binding check reads `active` (enrollment kept, nothing cleared, r5) | [Srv], Q1 on the sign-in page (owner null) |
| 4b | [A16-O] `W-S 3 still-bound` to 28, iPhone locked | binding still holds | delivered to the iPhone as 28's (enriched): the binding was never detached | owner, NSE |
| 4c | [Owner] sign in as **mr.jj (30)** on the iPhone; [A16-O] sends `W-S 4 in-flight` to 28 at the moment the owner taps Sign in | genuine replacement of a still-existing binding | registration 201 through `transferOnce`: binding moves to 30, one revision bump; 28's credential revoked; the app adopts 30's credential under a new tag and clears 28's entries and donations first (`mustClear`). The in-flight push for 28: minimal or absent, never 28's name/count on a phone now bound to 30; extension `minimal: credential revoked` if it fetched after the move (D4b/D4c path) | [Srv] rev, transfer reason; NSE; owner |
| 4d | [Owner] lock; website as 28 sends `W-S 5 to-30` to mr.jj | new owner receives | the iPhone (30) and the A16 (30) both show it, enriched (title = iamnaym0ri's name) | owner, NSE `dm details` |
| 4e | [A16-O] (30) sends `W-S 6 to-28` | old account silent | the iPhone shows nothing (no phone bound to 28) | owner, [Srv] |
| 4f | [Owner] log out of 30, sign in as 28, Rora open ≥ 60 s, lock; [A16-O] `W-S 7 back` | restore 28 | normal 28 notification; nothing of 30 left (name, count, badge); badge = 28's `/push/badge` | owner, Q1, Q2, [Srv] final rev |

If [Srv] cannot end a session in the store without the revoke flow, 4a–4c are a precise dependency for the coordinator
(not replaced by 1a or a logout). Restore: iPhone 28 active (record rev), A16 30 active, website test session logged out.

## 5. W-M — Main journeys needing hands, a second viewer or VoiceOver (sections can be split)

| Section | Who | Steps | Expected | Evidence |
|---|---|---|---|---|
| M1 Main posts — **superseded by the owner** (Android 53803f26/7c71eb67: Main has no tweets or posts; members post to Main by making a Verse) | [iMac] | check that no Create on Main / tweet / post entry exists anywhere (phone menu, top bar, Overview and Verse-preview pills) and that the profile shows Verse posts only | none of those entries; Verse Hub › Create unchanged | DOM probe (T1: phone menu has no Create and no Log out) |
| M2 Inbox v2 UI (C1) | [iMac] DOM + Q2; [Owner] real swipes | 1/2/10 messages → one row "1"/"2"/"9+"; tabs All/Unread/Requests/Content/Mentions/Social by left/right swipe, edge start ignored, vertical scroll keeps the tab; explicit Read, Read all, Dismiss, tap-to-ack; inbox open > 15 min then act | one row per conversation with username and protected picture (fallback only when unavailable), no bodies; Read/Read all advance only the requester's DM watermark, later messages stay unread; Dismiss keeps events and reads nothing; an expired token → 409 → refresh without acting on unseen newer messages; counts not added to Messages/OS badge | Q2 before/after each action |
| M3 History after profile, auto-loading older history | [iMac] alone | scroll up until 80/120 load by themselves (no button), park mid-history, header → profile → Back | rows and position kept; older pages land without moving the reader (PASS on T1: 131 rows, message 16 at −181 px, `device/t1-autoolder-results.json`) | WI counts/anchor |
| M4 Media and pickers (C1) | [Owner] picks; [iMac] reads composer state | DM: 4 photos; a camera-roll HEIC; a Voice Memo m4a; a > 12 MiB video; a PDF; cancel a picker; camera deny then allow; Look Into DM the same; Channel Hub reply (1 file) | DM/Look Into ≤ 3 × 12,582,912 B, 14 MIME; 4th refused in the client; HEIC: iOS hands JPEG, or the HEIC notice (record which); m4a refused; size refused; Channel Hub 1 × 10 MiB images/PDF/text | composer JSON, owner |
| M5 Playback, export, share | [Owner] | play + seek a received video; save a private picture; share › Copy Link / Email | plays and seeks; export works or an honest error; Email hands to Mail | owner; remind once about the Mail draft [C9] |
| M6 One real call | [Owner] iPhone + A16 | call from the DM, answer, a few seconds, hang up | both connect and end; no lingering call UI | owner, [Srv] |
| M7 VoiceOver | [Owner] gestures; [iMac] DOM at the same time | sign-in errors, dock/tabs, inbox tabs without swiping, delete/block dialog focus, a message's actions, composer, Command Panel launcher → Exit Verse | announced and operable; launcher activation (Android bc1d372e) works with VoiceOver | owner transcript |
| M8 Text size / motion | [iMac] alone | done on C0 (`device/c0-mcc0n1-results.json`); repeat clipping audit on C1 | marker 1.35/2/none live and cold; no clipped labels on C1 | probes JSON |
| M9 Keyboard | [Owner] types; [iMac] visualViewport | DM field, comments sheet | newest message and the field above the keyboard | WI JSON |
| M10 Block / Report / Unblock (C1) | [iMac] DOM or [Owner]; [Srv] for Report | 28 → 54 (`rora`): Block → "You blocked @rora." + Unblock → relation none; Report submitted only with [Srv] watching | relation `block` then none (`GET /rora/main/settings/blocks/relation/54`) | Q9, [Srv] |

## 6. Restore and close-out (every window) [C8][C9]

Auto-Lock, Focus, ring/volume, Attention Aware, Show Previews, Rora notification toggles, text size and Reduce Motion
(release the audit session), VoiceOver off, Network Link Conditioner off, Airplane off and Wi-Fi on (Q7 ok),
camera/microphone/photos permissions, iPhone signed in as 28 with binding active, A16 as 30, website test session logged
out, block relation with 54 none, every fixture post deleted (ids listed). Remind the owner once: discard the unsent
"Shared from Rora" compose in Mail. Record UTC end, what changed and what was restored in ios-status.json.

W-A (Android drives): the iPhone is passive; the iMac does not drive, send, install or switch during it; the owner sends
from the iPhone only the cues Android's script asks for; afterwards the iMac may take read-only Q2 snapshots.

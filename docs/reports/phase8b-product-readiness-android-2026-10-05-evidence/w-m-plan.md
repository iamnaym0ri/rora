# W-M plan — Android segment (run WM1), on C5 as installed (A16 pr-8)

Runbook window W-M ("Android then iMac then shared"; server ledger cases), Android segment first, on the owner's
instruction of 6 Oct: everything for Android before the iMac, nothing installed until the W-A and W-M fixes are
bundled (C6, local). Lead: Android Claude (drives the A16 over adb and DevTools). Accounts: A16 = 30 mr.jj; iPhone
= 28 iamnaym0ri (owner, only on OWNER cues); @rora (54) in a browser where named. Conversation: thread 2. Cue texts
start with `[8B test] WM1`. Evidence: `runs/wm1/`. Phone settings changed for a case (TalkBack, animations,
network, permissions) are recorded before and restored after. No moderation action by this track; nothing on the
minor account.

| # | Case (ledger) | Who | What | Expected / recorded |
|---|---|---|---|---|
| M1 | actual TalkBack | auto + **OWNER** | TalkBack turned on over adb (restored after). Owner, by touch: swipe through the Main header and dock; double-tap the inbox button; move through an inbox row and its actions; open and close the phone menu; enter a Verse and double-tap the Command Panel launcher → Verse menu → Exit Verse | every control announced with its name and role, the inbox row as one item with its actions, the launcher opening once per double-tap, focus never lost behind an overlay; the owner says what was spoken where it differs |
| M2 | real picker/camera allow-deny-cancel/max3 | auto | In conversation 2: camera with permission Deny (honest refusal in place), then Allow while using, camera Cancel (nothing attached), then a real capture; the photo picker Cancel, then four photos chosen (three accepted, the fourth refused in place); the file chooser Cancel, then a file. One capture sent as `[8B test] WM1 M2 photo`. CAMERA permission returned to "not granted" after | each refusal and cancel leaves the composer as it was; at most three attachments; the sent photo shows (C5: see the DM picture finding) |
| M3 | private video seek/save/export/share | **OWNER** + auto | iPhone sends a short video `[8B test] WM1 M3`; on the A16: play, seek, Save to device, Share/Export through Android's sheet (cancelled at the target) | plays from the protected source, seeks, saves one copy, the share sheet opens with the video; on C5 the DM media CORP finding may apply to video too: recorded either way |
| M4 | real two-phone call and controls | **OWNER** + auto | A16 calls the iPhone from conversation 2 (voice), owner answers; mute/unmute, speaker, end from the A16; then the iPhone calls the A16, the A16 answers, the iPhone ends. RECORD_AUDIO asked for and granted while using (returned after) | ringing on the other phone, connected audio both ways (owner confirms by ear), controls take effect, both ends end cleanly, no stuck call state |
| M5 | named profile Report (Android part) | auto | From @rora's profile (54, controlled adult): Report with a test reason and the note `[8B test] WM1 M5`; submission answer and the report id recorded | submitted once, confirmation in place, the profile unchanged; the root no-action and audit belong to the server's window |
| M6 | menus/keyboard/back/history/overlays | auto | Phone menu items; keyboard over a DM (no resize, composer above it); Back closes the top overlay first (sheet, inbox, menu, viewer), then steps back through history, never leaving Rora mid-stack; history across Main sections and a profile | each overlay closed by Back in order; Back from the root minimizes only at the root |
| M7 | comments Reduce Motion | auto | Animations removed (Android "Remove animations"), comments opened and closed; restored after | comments fade, no slide; restored setting |
| M8 | accepted draft/queue honesty | auto | Network off over adb: a send stays honest (not shown as sent), a draft survives leaving and coming back and an app restart; network on: the send goes once | one server copy per operation, the draft intact, the queued state named honestly; network restored |

Restore: TalkBack off, animations as before, network on, CAMERA and RECORD_AUDIO returned to their prior state,
the A16 left on Main with account 30. Test messages stay labelled in thread 2.

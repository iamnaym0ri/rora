# iPhone media window: cue sheet (C6 on the iPhone, production `ae721153`)

Owner on the iPhone (USB to the iMac, unlocked, Rora in front); the iMac records through Web Inspector with
`tooling/probes/win-arm.js` (requests, admission fields and row labels; no message text), inspects picked files in the
page with `win-media.js` (type, size, digest prefix, container brand, codec, rotation, duration) and removes the recorder
with `win-disarm.js`. Test text starts with `[8B test]`. Media is benign (a wall, a desk, a test card). Nothing is
cleared, edited in storage or sent under an old operation.

**Before:** DM 2 (28↔30) is closed on the website and the A16 (the A16 may watch for pushes); no other agent sends as 28 or
30; both clocks in UTC.

| # | Case | Owner does | iMac records | Expected |
| --- | --- | --- | --- | --- |
| 1 | A1 re-pick → A3 MOV | open DM 2 (the 6-character caption is waiting in the composer); paperclip → Photo Library → the same video as on 6 Oct; **stop before Send** | `win-media`: same digest as `34c278783a3c…`? container/codec/rotation/duration | — |
| 1b | | tap **Send** | POST 201, `admission: checking`, labels, release; A16 receives once | "Sending…" → "Checking media…" after 2.5 s → sent; new operation id; QuickTime accepted |
| 2 | A2 image | paperclip → Photo Library → a benign photo → Send | as above | released quickly; A16 receives once |
| 3 | A3 camera | paperclip → Take Photo or Video → ~5 s clip → Use Video; **stop before Send** → `win-media` → Send | codec (HEVC/H.264), rotation, duration, size | admitted, screened, released |
| 4 | A6 text during check | right after 3's Send: type `[8B test] text during check` → Send | text sent while the video is checked | text not held behind the video |
| 5 | A6 restart | send another short picker video; at once swipe Rora away and reopen it | (re-arm after relaunch) one row, no resend | released once |
| 6 | A6 offline | Airplane Mode on (Wi-Fi off) → `[8B test] offline` → Send → wait 15 s → Airplane Mode off | pending, then sent once under the same operation | one copy |
| 7 | A5 playback | play the iPhone's and an A16 video: sound, orientation, seek, Save | `win-range`: authorized 206 + `Content-Range`; anonymous refused | plays, seeks, saves |
| 8 | A7 push to the iPhone | press Home (Rora in background); the A16 sends a photo and a short video to 28 | owner notes banner time/content; taps one | no banner before release; one per message after; tap opens DM 2 |
| 9 | A9 (only with an agreed fixture) | profile picture to a benign test image, then back to the original | pending then live; restore | — |

**Known going in (Android's window, `fd1aac72`):** F-MW2 (server): a conversation reload can show "Awaiting review" during an
automatic video check because reads drop the sender's admission; F-MW1 (shared client): a real-tap text send can show a second
pending row for about a second. Record them; neither is fixed on the installed build.

# 2.2.4 iPhone client parity — native picker completed

Task `imac-parity-client`, execution `imac-mvzn9u91-f1d9e`, attempt 2,
PLATFORM-SWEEP r3. Input #1833, causation
`b7acdf74-1e27-4226-90d6-2f5d432615ac`.

**REVIEW-PASS for client `d90d4f0196a3e44322a6c674221ba878b47995a3`.**
PS-FUNC-IOS-740 is verified for the scoped candidate parity: the native photo
picker supplied the exact generated image, its stage reached `stored`, one
Only-me post completed, and native removal reversed it. The old caption-only
draft and unsubmitted composer-stage record were already discarded in attempt 1.
No iOS-native cause was established and no product code changed.

This completes the remaining phone prerequisite from #1835 / docs a45072b1.
It does not certify the combined 2.2.4 release or claim owner acceptance.
PS-3.26 and PS-3.11 remain in_progress for the delivery chain.

## Exact composition and carried proof (I/C)

Delta reviewed: `f147a603bdddcc5e4b3a200181e975c6bc0e6abc..d90d4f0196a3e44322a6c674221ba878b47995a3`.
Native source: `35b27392b4df3f7147fbccf2111988492968991c`.
Live backend remained R2.2.3 `758c6998ea84b949c58b2170a53b20fbe8b2620d`, confirmed
by the phone's read-only `/health` 200 at 19:56:06.045Z.

The retry checked current context, remote commits, this execution's board
messages, installed assets and recovery records before input. It reused the
ordinary candidate installed in attempt 1: **no rebuild or reinstall**. All
154 installed assets again matched; entry `index-CkJB-Cwt.js`. ZIP SHA256:
`10d79e4a7d8f30cae3ad4037c7339d9349386e125cb40c912c9b18278b0f4259`.

Carry the independently run **191/191** focused tests and source review from
`client-parity-d90d4f01.md`: bounded status/file/upload waits, ignored-abort and
lost-response recovery, flight lifetime, explicit retry gates, submitted fences,
actual discard callback and durable/session/view-change controls. Attempt 1's
ONE guarded ordinary build and in-place install, 357 legal bindings,
activationAllowed=false, 42 native-file identity checks, operations 18/18,
freeze 9813/9813 and zero private-data bundle findings also carry. Xcode 26.3,
iOS SDK 26.2, ordinary Debug 1.0.0 (1), iPhone only. This retry did not rerun them.
Prior accepted unchanged #1788 facets and server reviews #1824/#1830 carry.

## Preservation and native input (P2/I)

Owner confirmed the generated image was now in iPhone Photos. Its Downloads
copy is `/Users/josh/Downloads/sweep-test-740-native.png`; the original audit
asset remains in `evidence/740-native-picker/`. SHA256
`e68c25b70abf26aaf880c8479d1b55a83a2e925d95e7f98c622d828f032b9a37`:
192×192 PNG, 525 bytes, turquoise square on purple.

Fresh read at 19:46:00.954Z: Rora foreground, account 28, `/me` 200, Aesthetic
Feed, seven recovery rows, working and durable journals identical. No old test
draft or composer-stage record remained. These were the same rows preserved by
the attempt-1 cleanup; it was not repeated.

Native XCTest input opened Compose in already-joined Aesthetic Verse 1,
entered `[sweep-test] iPhone 740 native picker d90 20261102`, and selected
Only me. Native caption typing and keyboard accessory dismissal worked. DOM
readback during native focus showed outer scroll 0 and visual viewport 508;
after dismissal it returned to 896. These readings do not certify unrelated
keyboard or large-text cases. No accessibility setting was changed.

Native Photo Library selected exactly the owner-provided generated image, then
Done once. No Inspector file assignment, DOM click or injected change event.
The returned file's name, type, size and SHA256 exactly matched the fixture.
No other photo was selected. Fresh screenshots and current target/foreground
checks preceded native inputs. Raw photo-library captures remain private;
only capture hashes, scoped metadata and sanitized transport evidence are in git.

## Transport and outcome (P2/I/live)

Stage operation `a3a4f6b7-12dd-47c8-8c96-9d0fa5156b60`, slot 0. All network times
below are the observer's **host UTC** on 2 November 2026. DOM timestamps in the
JSON use the phone's clock; no elapsed duration mixes those clocks.

| Event | Request | Response / observation |
|---|---|---|
| Pick-time status | 19:49:47.490203 | 200 at 19:49:50.348957; typed `absent` |
| One stage upload | 19:49:50.363629 | 201 at 19:49:53.315222; `stored` |
| Send-time status | 19:50:41.475213 | 200 at 19:50:42.571311; same stage `stored` |
| One post Create | 19:50:42.588580 | 200 at 19:50:44.106107; `ok:true`, post 3508 |
| One native Remove | 19:55:14.195788 | 200 at 19:55:15.561278; `ok:true`, post 3508 |

WebKit transport metrics report **958 multipart body bytes sent** for the stage
request, including the 525-byte image; protocol h3. The observer's 433-byte
`postDataByteLength` describes the visible multipart metadata and is not the
file size. The upload response completed; no hanging or second binary upload
was observed. Send checked and consumed the stored stage. This demonstrates
client stage reuse, not an independent server classifier-cache audit.

The watcher observed terminal `stored` after **9.033 seconds** measured from its
picker-Done script start, including the fresh-screen/input guard. Composer
remained ready, Post/Close/Remove controls enabled, one tile, no error or scan
notice. One native Post then returned to Feed with image 192×192 complete after
**4.792 seconds** measured from the publish script start, also including the
guard. Post 3508 rendered normally in Feed and its own Post Focus, with no
review/scan UI. Initial render used a local blob URL; this is **not a remote
media-URL serving proof**. The own-post read later showed admission released.

## Reversal and final state (P2/I/live)

The own Post Focus route was `/verse/aesthetics/feed/item?postId=3508` with the
exact test caption. Native Post actions → Remove post → Remove sent one DELETE.
The focus closed to Aesthetic Feed, `Post removed` appeared, and the card was
absent (19:55:16.984Z device). A read-only own-persona list returned 200 with zero
post-ID/caption matches at 19:55:27.108Z. This is the observed normal-focus close;
it is not a separate cold direct-route test for 731. Storage purge completion
remains the server's reconciliation responsibility.

Native Exit Aesthetic and Feed returned the phone to `/main/feed`. Final fresh
read at 19:56:04.997Z: Rora foreground, account 28, `/me` 200, no dialog, BODY
focus, viewport 414×896, seven rows exactly equal to the initial rows. Working
and durable journal hash:
`ffb8532ede92d85dd658d3e18c2534d200f060470ec63e5a4fcfc431d1b68381`.
All push-state hashes also match. Both new test draft/stage keys are absent.
The five owner rows, prior room operation and empty Look Into draft are intact.
WDA runner and both USB forwards were stopped. No new test content or local
cleanup remains. The generated Photos fixture remains; no photo-library deletion.

## Limits and next action

No forced live timeout or backgrounding was introduced; those failure branches
have source/fixture evidence, not new physical failure proof. The native-picker
success is on the fixed d90 candidate, not a controlled reproduction of the old
R2.2.3 native path. No native WKWebView/file-provider defect is proved. No new
VoiceOver, text-size or edge-Back claim; unchanged accepted facets carry.
No new cross-account, author's held-profile, 732 room-media or store proof.

Server/coordinator: carry this exact client-parity verdict into the separately
reviewed 2.2.4 assembly. Every required combined-release CI job, including Legal
Artifact Integrity, must pass. Use post 3508 / stage a3a4f6b7 for any read-only
server cleanup reconciliation; do not recreate the test. Final combined release
install/verification and owner acceptance remain separate gates.

MAIN UI TOUCHED: none authored; reviewed approved 740 recovery surfaces only.
Skills used: rora-iphone (native input and exclusive device lock). No production
SQL, deploy, environment change, user email, call, network-setting change,
uninstall, account switch, store upload or unrelated data mutation.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-d90d4f01-native.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-d90d4f01-native/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

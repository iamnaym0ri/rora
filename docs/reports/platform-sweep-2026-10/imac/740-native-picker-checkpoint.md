# 740 native-picker checkpoint — 2 November 2026

Execution `imac-mvzkaqle-z45j7`, imac-fix-release, PLATFORM-SWEEP r3.

**Blocked before file selection. The upload hang was neither reproduced nor disproved. No iOS-native cause is established, and no product change is proposed.**

## Source and scope

Installed R2.2.3 `758c6998ea84b949c58b2170a53b20fbe8b2620d`, native `35b27392b4df3f7147fbccf2111988492968991c`, client `f147a603bdddcc5e4b3a200181e975c6bc0e6abc`. The earlier install receipt #1814 carries: ZIP SHA256 `549a800d83f80995dbd9b6c404555e2080b9a6d3bf306e3eddfcf3afa7e6d354`. Fresh phone reads show the same entry `index-D6nuTAgY.js`, account28/me200, and live health200 at the exact release. No build or install this turn; no new binary-verification claim.

Fetched the exact server report commit `c354fd80d561ce265cf104e7157ca3253aa4fcfd`. All four validated report/evidence/context hashes match #1817. Server #1817 establishes that parked operation `2ee830cb-347d-448c-9e6f-15b0141e2d69/0` never reached the API: no stage, object, prescreen or post. That supersedes the prior phone receipt's unknown server outcome. 732 belongs to the server's room-only authorization fix; no repeat of its deleted message.

## Native observations and stop

- P2 native: WDA started once using its existing runner. The owner entered the passcode. Fresh foreground was Rora; the existing draft was visible. Preservation at18:04:35.427Z matched the last receipt exactly (`f31e76eb…`).
- P2 native: at18:05:10.076913Z, tapped Discard once for the reconciled old test draft. The app returned to Aesthetic Feed. At18:05:21.532Z the visible draft row was absent, but `composer-stage:aesthetic:1:1:new` remained exactly unchanged. No direct journal edit was made. Source `useComposerStages.js` / `composerStages.js` does not clear the non-submitted stage when the composer discards its visible draft; Android should include this residue in 740's exit cleanup.
- P2 native: prepared a caption-only draft in existing Aesthetic Verse1/persona1, visibility Only me: `[sweep-test] iPhone native picker 740 20261102`. Native media control opened iOS's Photo Library / Take Photo or Video / Choose Files menu. Photo Library opened normally; no permission or consent was granted, and no item was selected. Cancel returned to Rora.
- No generated test image could be identified in the visible library. No personal/unknown image was selected. The installed app lacks `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace`; it does not expose a Rora Documents location for provisioning this fixture through Choose Files. No file was copied into a device container and no other app was opened.
- Prepared a local deterministic fixture: `evidence/740-native-picker/sweep-test-740-native.png`, 192×192,525bytes, turquoise square on purple, SHA256 `e68c25b70abf26aaf880c8479d1b55a83a2e925d95e7f98c622d828f032b9a37`. It has **not** been imported to the phone, selected, or uploaded.
- P2/I stop: Close composer opened the new draft's discard confirmation. Immediately before its Discard tap, the foreground guard read `com.apple.springboard` at18:09:24.080502Z and refused input. The queued exit lookup found no target and sent no input. There was no retry of Discard, no reactivation and no native input after this stop. A later read-only screenshot showed Rora's discard confirmation again; this did not authorize resuming under the stop-on-foreground-change instruction.

## Transport and absence evidence

No new file-selection attempt occurred. Therefore there is no new upload start, bytes-sent measurement, upload response or five-minute upload observation to report. The passive Network observer captured zero stage-upload and zero stage-status requests. This is **not** evidence that the native-picker upload works, and is not a repeat of the earlier Inspector File/change experiment.

The prepared observer records request start, response/failure and numeric `Network.loadingFinished.metrics` when supplied. WebKit exposes request-body byte counts in completion metrics; missing metrics must remain unavailable, not be reported as zero. [Official WebKit Network protocol](https://github.com/WebKit/WebKit/blob/main/Source/JavaScriptCore/inspector/protocol/Network.json). The observer does not intercept requests or log headers, tokens or bodies.

Read-only own-post list at18:10:26.503Z returned200 with zero exact matches for either old or new test caption. Health200 was R758c6998. No Create, upload, send or server deletion was performed this turn. Old server-side absence is #1817's authoritative read-only reconciliation; this turn added only local caption text. No new stage was allocated. Server catalog queries were not performed by the iMac.

## Preservation and remaining cleanup

Final18:10:14.816Z: account28/me200, same installed entry, working=durable journal `1c0949a33588b13830893c130fed7a97027bfe14f903f62be02b359f70ae144a`,9rows. All five original owner rows and all push hashes match the initial read. Eight of nine initial rows are byte-for-byte unchanged. The only changed row is the authorized test draft, now caption-only. Old stage row remains unchanged; no direct storage write or deletion.

Phone remains at the new draft's discard confirmation, no keyboard; it was **not** returned to Feed. New caption-only draft cleanup is incomplete because the foreground guard stopped input. Old visible draft was discarded, but its stage-recovery row remains and needs the normal product cleanup path. WDA, runner and8100/9100 forwards stopped.

## Next action and limits

Owner: save the prepared PNG to iPhone Photos, keep Rora awake at this draft confirmation, then admin retry `imac-mvzkaqle-z45j7`. No password or passcode value is requested. On retry first verify the saved state; discard the caption-only draft once, then perform the one native photo selection/upload observation. Do not replay the old stage0 or deleted room messages. Android owns the upload terminal-outcome and stage-discard behavior; iMac changes native code only after native causation is demonstrated.

740 remains open; 731 and #286 post proofs remain unverified. 733's prior native keyboard pass carries. PS-3.11 and PS-3.26 remain in_progress. No owner acceptance, new native source, or store readiness claimed.

MAIN UI TOUCHED: none authored. Skill used: rora-iphone, `/Users/josh/.codex/skills/rora-iphone/SKILL.md`; SWEEP-SOCIAL authorizes only the tagged test work. No AppleID, consent tap, call, network/account change, user email, production SQL/deploy/environment change, or build/install. Five inherited untracked entries preserved; all three Vercel deployment guards remain false. Private screenshots stay local and are indexed by path/hash; no library images are committed.

Evidence: `evidence/740-native-picker/{receipt,preservation-comparison,transport-summary,own-posts,private-capture-index}.json`, preservation snapshots and generated fixture. Context: `context.md` at this report commit.

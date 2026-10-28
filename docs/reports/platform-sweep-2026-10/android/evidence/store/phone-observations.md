# A16 read-only store-flow receipt

Proof: installed/native observations plus read-only JS inspection. Date 2026-10-28 UTC. Source `da50a94c3b94b23503f2e62e11d05d59e0f16748`, product `ccee4b3f49c8df3767257d44e2a45bd81913d373`. No product changes, build, install, form submission or social test action.

## Preservation

- At23:11:19 device status: connected SM-A166U/Android16,1080×2340,density450; awake/unlocked, launcher foreground, Rora background pid31377. Version1.0.0/code2, lastUpdate2026-10-28 03:58:56.
- Own lock acquired23:11:49: `android-managed PLATFORM-SWEEP android-mvsq9k43-0dgxj`. No conflicting forward. Rora launched from the safe launcher state.
- Device `pm path` followed by `sha256sum` of its installed base.apk returned `46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b`, byte-identical to audited `C:/rw/verse-s2-out/s2-s2-ux2r.apk`. This carries the artifact target, libraries and debug signer evidence to the installed app; it is not a Play release.
- React auth context reads account ID30. Current username is `mr.jj`, not brief label `hack3r`; no identity/account change made. Stable ID matches owner authorization. Do not assume a username change was made by this audit.
- [Before](preservation-before.json)23:15:11 and [after](preservation-after.json)23:20:32: four durable drafts, zero actions; identical journal hash `54b653cbd44b6dd02501bcab87e3bacfdf03884a25427e707d0ce42dd22225e3`, row value hashes, cookie-value hash and all localStorage key/value hashes. No raw cookie/session value printed or committed.
- Background preservation helper initially timed out. Relaunching the existing app allowed the same read-only helper to finish. First failed read makes no preservation claim.

## Native sequence

Started on resumed `/verse/broadr/feed` within an existing view. Back closed that view to BroadR edition, same route. Native Back alone did not exit the Verse. Open Verse menu → Exit Verse → Main preview → Main menu → Settings. No content, member, call, report, share or send controls touched.

1. Settings index: Account Lifecycle below fold. Native row-area swipes at23:17:28,23:17:54 and23:18:46 leave outer scrollTop0. Tool refused offscreen lifecycle taps; no blind tap followed. Each refusal left an own tcp9222 forward, which was removed under the existing lock before further inspection.
2. Read-only geometry: viewport384×832 CSS px; body height706/scrollHeight1021; rail wrapper841/841, overflow:auto and overscroll:contain; rail overflow:hidden, overscroll:none. Index screenshot [settings-list.png](settings-list.png). Native gutter swipe at23:19:12 from(50,1700)to(50,800) moves body scrollTop315.38 and lifecycle top from906.71 to591.33. **PS-UX-ANDROID-403**: ordinary swipes trapped by nested scroll containment; narrow gutter workaround. CSS/source diagnosis is supported by this contrast, not claimed as a verified fix.
3. Support → Send feedback opens an empty category/subject/body form. [feedback-form.png](feedback-form.png). No typing/submission; Close modal and Back returned to index. In-app feedback reachability proven; delivery/queue not tested.
4. With gutter workaround, Account Lifecycle loads own deletion/handover status. No handover or deactivation selected. Native scrolling reaches max253.51; Delete account is30.71CSSpx high at top770.40. A center tap at2210 physical pixels does not open it. Screenshot [lifecycle-bottom.png](lifecycle-bottom.png) shows overlap with system navigation area. A freshly located upper-portion tap at(285,2180) opens the dialog. **PS-UX-ANDROID-404**: bottom inset/target issue. No injected scroll or synthetic click used.
5. [deletion-confirmation.png](deletion-confirmation.png): Schedule account deletion,30-day recovery explanation, optional feedback, password confirmation. Password and feedback empty; final Schedule deletion disabled. Native Cancel at23:20:31 closes the dialog. No reauth code, password, deletion or deactivation request was sent by an agent control.
6. Back to settings → Back to Main → HOME. Lock released23:20:47. [phone-end.json](phone-end.json) confirms launcher foreground, no lock, no forward, no keyboard. TalkBack/text/network settings unchanged. Background Rora remains signed in.

Screenshot evidence is restricted to own settings/forms. The initial BroadR screenshot remains local outside git because it contains content. All included screenshots contain no credentials, private communications or other users' content.

This is not the whole A16 pass. TalkBack, largest text, all social flows, push, cold start/memory and emulator/tablet checks remain open. No new source tests were warranted for this docs-only observation chunk; the prior50 tests carry unchanged.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/store/phone-observations.md

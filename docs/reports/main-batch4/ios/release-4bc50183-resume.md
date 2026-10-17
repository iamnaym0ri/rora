# MAIN-B4 — R2 iPhone delivery and resumed observations

**Installed source: `4bc50183b7cde1d2fb3e87f2cfa3934fbae8ae35`. Delivery and preservation verified; IOS-01 remains a confirmed defect.** This completes the interrupted `ios-release` execution `imac-mvc1qn14-7d23k` under retry a2. No owner acceptance or batch completion is claimed.

## Exact build and retry boundary

The [original receipt](release-4bc50183.md) records the two GO gates, clean exact-R2 checkout, Xcode build, unchanged signing, in-place installation, and all **98 installed web resources** matching the signed artifact. Archive SHA256: **`a4cf3ca53d6df33130f686899096227b194c034382816f75bef77654f3a86d1b`**; entry `index-B6SM81l3.js`. [Build receipt](release-4bc50183/build-receipt.json), [installed assets](release-4bc50183/assets-completed-result.json).

Before resumed input, I fetched exact R2, checked remote branches and this execution's board messages, rehashed the existing archive, and inspected the connected device, registration, app state and app data. The same installed bundle `6475A95C-4746-42FB-B5F1-B36005F0037A/App.app` was running as PID71817, account28 authenticated with HTTP200, entry unchanged, 24 drafts and zero pending actions/mutations. The phone was unlocked and idle in Rora with the empty Reply context left by attempt a1. **No rebuild, reinstall, app restart or data replacement occurred in a2.**

Device: USB iPhone11, iOS27.0 (24A437), WDA16.15.0, 414×896 points. Actual input below is XCTest/WDA touch and software-keyboard input. DOM inspection only measures the resulting state. The exclusive device hold covered the sequence.

## Installed results

| Item | R2 observation |
| --- | --- |
| **B4-R-IOS-01 / B4-01.10/.11** | **FAIL.** Attempt a1 established empty Reader303/work3452 direct focus in both half and full mode pans the document388pt. This retry reproduces half mode with synchronized native measurements below. Header moves behind the sheet; Done restores document0. No closure from mocks. |
| **B4-03.6** | Caret paints inside the empty composer in the sampled half/full R2 captures, including the new native-focus capture. This does not waive the separate document pan. |
| **B4-01.6** | **PASS sampled Edit paths.** Half-mode Edit in a2 and full-mode Edit in a1 both retain document0 and meet keyboard boundary508 with no background gap. Original comment text is unchanged; Cancel edit resets the mode. |
| **B4-01.7** | **PASS Reader repeat.** Half-mode Reply lower-left swipe35,477→35,555 keeps document/visual offset0 and sheet bottom508. Full Reader repeat passed a1. The Aesthetic-specific R observation is carried as prior evidence, not recertified here. |
| Background isolation | Search-position scrim tap249,76 dismisses the half sheet without opening Search; Feed packet focus returns, inert count33→0. The a1 native AX isolation result carries. No claim of VoiceOver navigation. |
| **B4-12.1/.3/.5** | **PARTIAL, IOS-01 remains.** Initial Create name focus and switching to address while keyboard is already open retain document0. After Done, native address tap185,467 pans214pt. Lower multiline tap65,441 pans approximately285pt (284.5 visual offset). Inner body reveal works: scrollTop1346→1509, input bottom500.27 above keyboard508. Native typing five temporary characters advances caret0→5; five backspaces restore0. Done and Back restore document0, no dialog/inert residue. No Create/Assemble action. |
| **IOS-02** | **PASS sampled MOV.** Native selection imports `IMG_5541.mov` (1,218,747 bytes), and its opening frame is visibly painted before Play. Read-only media state: readyState4, 1440×1920, currentTime0.001, paused=true, no error. No Play was used. |
| **IOS-03** | **PASS.** Open Reader303/3452 through Look Into, return to list, switch to DM, open existing thread: empty composer correctly says **start yapping**. |
| **B4-08.4/.10; 50MB gate** | Three files selected in one native picker operation: MOV1,218,747 bytes, JPEG56,026 bytes and MP4**13,873,644 bytes**. Both videos decode to readyState4 and remain paused at0.001; JPEG decodes873×956. The larger file exceeds the former12MiB limit. All previews removed without Send. **Exact50,000,000-byte physical picker selection remains unverified**: the inspected local Files folder held only small files; the available sampled videos were below50MB. Existing exact-N synthetic contract checks are not phone proof. No provider/upload-capacity claim is added. |

The first picker inspection occurred during native import and saw zero app previews; the settled inspection17seconds after Add showed all three. An early Photo Library capture also preceded presentation. Neither transient is counted as a successful import or a product defect.

## Native focus diagnosis requested by the owner

Read-only LLDB getters on the installed process, with the process resumed for the real empty-composer tap. No property setter, swizzle, scroll reset, delegate replacement or code patch was used. [Exact getter transcript](release-4bc50183-resume/native-lldb-properties.txt), [measurements](release-4bc50183-resume/native-measurements.json), [bundled configuration](release-4bc50183-resume/native-config.json).

| Native/DOM measurement | Before focus | After native focus |
| --- | --- | --- |
| `WKWebView.scrollView.contentOffset` | `{0,0}` | **`{0,388}`** |
| `contentInset` (top,left,bottom,right) | `{0,0,0,0}` | `{0,0,0,0}` |
| `adjustedContentInset` | `{0,0,0,0}` | **`{0,0,388,0}`** |
| `isScrollEnabled` | **false** | **false** |
| `contentInsetAdjustmentBehavior` | **2 / never** | **2 / never** |
| WebView frame; content size | 414×896; 414×896 | unchanged |
| DOM scrollY / visualViewport.offsetTop | 0 / 0 | 388 / 388 |
| visualViewport.height | 896 | 508 |

The actual URL is `capacitor://app.rorasocial.com/main/feed`. `ios.scrollEnabled` is omitted from the bundled Capacitor config, but R2's Main policy is demonstrably active: the actual scroll view is disabled before and after focus. `ios.contentInset` is already `never`. **No Capacitor Keyboard plugin is registered and no Keyboard resize mode is configured**; a plugin mode must not be inferred from WebKit behavior.

This narrows the remaining defect to native keyboard/focus viewport adjustment despite the disabled outer scroll view. Reapplying `isScrollEnabled=false` or `.never` alone would repeat existing state. A next native fix should investigate scoped focus/keyboard scroll-into-view handling or resize behavior while preserving DOM inner scrolling, selection, detents and cleanup. The precise private WebKit call path was not traced. Physical device proof is required before publishing that fix, per the owner's directive; this delivery task makes no speculative runtime change.

The first LLDB attach was not ready for evaluation and a follow-up attach crashed the **host debugger**, not Rora. The bounded retry with exact build symbols succeeded after attachment completed. Failed commands/transcript are retained privately. PID71817 remained unchanged. LLDB detached normally after the measurements; native Done restored document0 and the sheet remained usable.

## Preservation and return

[Comparison](release-4bc50183-resume/preservation-comparison.json): final account28 HTTP200; **all24 preinstall draft value hashes equal**, four push-binding hashes equal, secure session-cookie value hash equal, durable journal matches working, actions0/mutations0/unknown types0. Whole journal bytes changed through UI bookkeeping; this is not represented as byte equality. The one-character legitimate Aesthetic3443 draft and existing reply contexts were preserved. Only the empty Reader3452 Reply context created by this execution was cancelled.

All temporary Create text and three local attachment selections were cleared through native UI. The a1-owned inspector slot was removed; successful inspections remove their own transient result slot. No listeners/collectors were installed. Debugger detached, inspector closed, device hold released. Final native app state4 and capture show loaded Main Feed, keyboard closed, document0, no overlay and no inert nodes. No Send/Post/Like/Share/Report, logout/account switch, uninstall, storage clear, protected replay, production change or deployment was performed in this retry. The a1 external-foreground interruption remains documented in the original receipt; final Rora preservation now verifies the original draft/session boundary.

**Next:** server reconciles this installed R2 receipt with Android#283 and carries IOS-01 (Reader and Create) into the authorized native fix round. Keep exact50MB iPhone picker proof open; provide a known local boundary fixture for that next device session. Source review and installation are complete for this R2 attempt, but the root-pan requirement is not fixed or accepted.

[Verification](release-4bc50183-resume/verification.json), [124 command receipts](release-4bc50183-resume/actions.jsonl), [selected inspection evidence](release-4bc50183-resume/selected-evidence.json), [capture hashes](release-4bc50183-resume/private-capture-manifest.json). Published captures: [half Edit](release-4bc50183-resume/captures/reader-half-edit-screen.png), [Create multiline](release-4bc50183-resume/captures/create-multiline-screen.png), [empty Reader focus](release-4bc50183-resume/captures/native-after-focus-screen.png), [returned Feed](release-4bc50183-resume/captures/returned-feed.png). Private picker/DM captures remain local.

# Friends fractional restoration — exact successor review

Run 11, 2026-10-13. **Focused independent review PASS for C `87a255e536564adf9e940507ee41c2d2921d4b18`. Ready for server assembly using the existing R8 server lineage and deployed backend.** AND-R8-FRIENDS-01 is corrected in this proposed source; it remains present in installed R8. No phone access, native build, installation or deployment occurred during this review.

## Verified source and scope

| Identity | Exact value |
| --- | --- |
| Complete client C | `87a255e536564adf9e940507ee41c2d2921d4b18` |
| Android publication | `6ce43f5e2e0e1a4d762b6ba988d444fe8dc73381` |
| C root tree | `894a0f87b45f4f1a5699f2eab4656422aab18582` |
| Frontend tree | `4493a003a99c71e7daee9fca2c9f3501614e26f2` |
| Shared tree | `ff74d420bc6d2490d49f1c8f66366e8229bfe8a2` |
| Previous accepted C | `3e4fb601cef7b55cd6be137a24e5f5ecf870a325` |
| Tested worktree | `/Users/josh/Projects/rora-ios-feed1-c87a` |

Verified all 81 changed blobs from previous C, reconstructed the original commit bytes to the exact C SHA and matched its complete root/frontend trees. The later Android publication is documentation, not the implementation identity. Exactly two frontend files differ: `friendsScrollRestore.js` and its test file. FeedSection, portal/focus infrastructure, CSS, native projects, dependencies, backend and shared contracts are unchanged. The tested worktree is clean after checks.

C inherits backend tree `36f6708168a0db4d30efe244b509b4270cf6865b`; it is a complete client source, not the next combined release. Server assembly must preserve deployed S `ad5159af8b7157ff8a38319a364ca6b833403191` / backend tree `c465ff15d117db7ffdea2b479044f6c2019c3a27` through the R8 server lineage. No new RPC/API rollout is needed. Separately deployed website W `deddcfb937bbd2327cf7d319259a76a187b6f057` and Aesthetic remain preserved.

## Findings and independent evidence

The old helper rejected the physically accepted target `10.311111450195312` because integer dimensions reported range10. The successor permits a one-CSS-pixel rounding allowance before assignment, then reads back the actual position. It requires the same connected, measurable node and a result within that allowance. A positive target cannot complete at zero. The guard for genuinely insufficient layout remains; no delay, forced reset or new retry loop was introduced.

Reviewed the unchanged Feed lifecycle consumer as well as the helper: current-session checks precede completion, detached/zero layout stays pending, ref replacement cannot consume a successor's target, cancellation is permanent, and completed restoration does not overwrite later user scrolling. Pointer/touch/wheel/key intent, ResizeObserver ownership, profile return snapshot and modal cleanup remain unchanged.

| Independent check | Result |
| --- | --- |
| Original Android/iMac regression | PASS with its original assertion; only import path adapted. Saved/actual10.311111450195312, integer range10. Run10's exact-R8 failure is retained. |
| Changed controller tests | 10/10 PASS: five rounding/readback cases plus five unchanged lifecycle cases. Covers rejected write, excessive clamping, small nonzero target at zero, short layout, detached node, replacement during assignment, invalidated session, cancellation and later user scrolling. |
| Real Chromium geometry, original supplied browser assertions | PASS. Same DOM: R8 stays0; successor restores exact10.311111450195312. Later3.9111111164093018 position remains; genuinely insufficient range retains the target until expansion. Only the baseline-module import path was adapted. |
| WebKit actual setter/readback | PASS. The recorded Android target is attempted against real WebKit range10 and completes at actual10, within tolerance. Subsequent user4 remains. Insufficient/detached layout preserves pending state. A0.75 target is actually truncated to0 in this engine and correctly remains incomplete. No scroll getter/setter override. |
| WebKit settled profile Back | PASS with the previously accepted assertions and waits: five-row viewport, nonzero120 restoration, explicit dismissal and closed state after reload. |
| WebKit zero-layout/live focus/later scroll/dismissal | PASS using the unchanged accepted probe: connected zero-height return later restores120; live portal, focus and Feed isolation pass; user310 survives resize; dismissal retires pending restoration, reopen0, reload closed, modal locks released. |
| WebKit real mocked-session boundary | PASS using the existing instrumented probe without weakening its assertion or changing waits: saved120 retires when the isolated fixture account changes, revealed list remains0, later resize cannot revive it, isolation cleans up. No real account switch occurred. |
| Targeted ESLint and runtime whitespace | PASS. |

The ten controller checks and all browser executions above are iMac-authored verification of Android's exact source. The original regression and three lifecycle probes retain their prior assertions. The separate WebKit readback fixture is newly authored review evidence. Android's 17-test and full frontend build receipts are retained as **Android-authored evidence**, with changed-file hashes matched to tested C; they are not relabelled independent runs. No broad baseline suite was restarted.

## Fixture limitations and preserved failures

The first newly authored WebKit geometry fixture required at least one naturally produced fractional position above the integer range. That fixture condition failed: all 12 measured combinations of CSS zoom/height in desktop WebKit yielded integer accepted positions equal to their integer range. The failing source, output, JSON and local trace remain retained. This is not claimed to reproduce Android's physical quantization in WebKit, nor silently converted to a passing test.

A separate readback case supplies the **recorded Android snapshot value** to the real WebKit scroll setter and verifies its actual clamped result and completion state. Independently replaying the original geometry fixture in Chromium reproduces the original failure and successor success exactly. These two results establish the respective engine behaviors without inventing native iPhone proof.

Local harness startup issues (dependency symlink, module/path loading, browser selection scope) and an initial expression-wrapper semicolon error are also recorded. They were corrected in review tooling only. The three passing lifecycle cases were carried forward; only the affected browser probes were rerun. No application source or existing lifecycle assertion changed.

Run8's ambiguous additional session-reset observation remains historically unexplained; the passing current session-boundary test does not retroactively resolve its cause. Desktop WebKit is not installed WKWebView, and neither a native gesture nor owner acceptance is certified here. Broader accessibility, live recovery/social writes and store obligations remain open.

## Carried proof and delivery boundary

Unaffected IR-FB1-01/02/03, prior IR04 detached-host correction, Search/comments/Share/Inbox behavior and scoped backend implementation evidence carry from accepted reviews `9b576644ab5ae1b9bd3cae6be4ca93b5f31c0145` and `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a`. This helper has only the Friends Feed lifecycle consumer; shared modal infrastructure was not changed, so its unrelated consumers were not retested.

Both installed phones remain exact R8 R `aa0044689e4a893eb059b29e0f032c54745fc98a`, C `3e4fb601cef7b55cd6be137a24e5f5ecf870a325`. Android publication743e48c5 and iPhone publication9b55b6a7 retain installation/preflight PASS separately from the installed Friends defect. Historical draft counts are not a fresh replacement boundary.

**Server handoff:** assemble reviewed C with existing R8 server lineage and already deployed backend, preserve website/Aesthetic, and publish exact combined identities and platform handoff. No repeat backend rollout or unrelated deployment.

**iPhone delivery:** after that matching handoff, build/install only the reviewed combined candidate at a safe owner stopping point, with freshly inspected account28, signing, session, drafts and pending state. Preserve legitimate intervening activity; in-place installation only, then the brief affected Friends check. This review does not authorize interrupting the active walkthrough or installing C privately. No extra owner checklist is requested.

Verse-owned comments remain originating Verse activity even from Main. Native notification delivery, same-event Overview aggregation, authorization/preferences, missing integrations and pagination/reply-continuation findings remain deferred/unverified. No notification, retry or pagination contract changed. Protected media/recovery operations remain untouched. Automatic deployments remain disabled.

All review browser processes exited and the owned localhost4198 Vite listener is closed. Evidence is adjacent in `codex-ios-feed-fractional-review-2026-10-13-evidence/`; `observations.json`, `verification.json` and `handoff.json` provide matching dispositions. Local traces/caches stay in the repository evidence directory and are excluded from publication; their trace hashes/paths are recorded. This report and selected evidence are published on `ios/feed-batch1-review`, with exact publication and owner-copy receipts alongside the report in `/Users/josh/Downloads/roraDev/rora-main refinement`.

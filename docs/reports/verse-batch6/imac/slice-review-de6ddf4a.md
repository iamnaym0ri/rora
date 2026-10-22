# Corrective Ink slice review — de6ddf4a

21 October 2026. Task `imac-review-slice`, execution `imac-mvhqy5yo-tjiqw`. Exact reviewed client **de6ddf4ac4fc68603678289a747a4f399f29a4e8**, product **9e024f68bca1e37ec993038e94343d72c63cd94e**, delta from **31a7b2f3cc27b0d4e2c753d8d82aa286717763b8**. Previous scoped passes and limitations remain in [the first slice review](slice-review-31a7b2f3.md); this is not a whole-Stage-1 review.

## Verdict and remaining finding

**CHANGES-REQUIRED: evidence supplement only.** No new product defect was reproduced in this delta. I6-SLICE-02 is independently cleared within the isolated elapsed-time/native-input scope. I6-SLICE-01's colour repair is verified on both phones at normal size and on the iPhone at200%; its remaining requested Android200% coverage is explicit below. The UnitB gate is not yet a full pass.

**I6-SLICE-03 — missing enlarged Android delta evidence (B6-1.24, B6-1.16; D5/D8).** Phone/build: A16, exact9e024f68/de6ddf4a (palette files equal a1c2bd668). Screen: Daylight and Night Menu→Content and identity→archive identity editor/notice at200%. Expected: physical captures showing readable text, retained scheme, reachable child controls and an unobscured focused field. Observed: the supplied set8/long-visit reports, native event logs and final screenshots establish normal size only; no enlarged setting/measurements/captures exist in that packet. This is an unverified requirement, not an observed Android rendering bug. Evidence: [received-file manifest](evidence/ink-delta-de6d/android-provenance.json), remote set8 report and `*-final.png`/`phone-events.jsonl` at exactde6ddf4a. Android should supply one bounded native200% cream/dark child+editor check with fresh preservation and ordinary restoration. No code change or iPhone repeat is requested if those files remain equal. Carry all this review's unchanged passes.

## Review basis

C: fetched exact remote source; both advertised input hashes match committed bytes. Publication is documentation-only over the product. Separate local composition **4d54f19f164510e8c05b65fb949b9b7de0210210** adds only native **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**. Its shared client/backend/shared trees equal the product; its iOS tree equals the native source. No shared-client or native product edits were authored in this review.

P2 scope: direct native WebDriverAgent input on the iPhone11, iOS27.0, 414×896 CSS pixels; independently inspected Android A16 screenshots, event records and measurements at the exact cited sources. Fixture account1001 is isolated from real account28 by `b6-reader-fixture.local`, CSP, denied external transports and synthetic responses. No real social writes. Web Inspector provides separately labelled read-only geometry, hashes and contrast. The 200% iPhone setting uses the exact web effect of Rora's native text bridge; it is not an OS Settings gesture. The elapsed-time case uses native touch on the fixture's 28-minute clock control; timers/lifecycle are not advanced.

Android evidence is bound by [provenance](evidence/ink-delta-de6d/android-provenance.json). Normal-size palette/editor evidence from `a1c2bd668` carries into de6ddf4a by exact relevant source equality. Long-visit evidence is from product9e024f68. Ordinary APK bb10c37a5b6ec8056a1321c876ed85e024f8fa145587cb19bf053bbdcd3d132b was pulled byte-identical; account30/12drafts/0actions journal unchanged in the peer receipt. Android's 200% child/editor delta is absent from the supplied evidence.

## Physical delta results

| Check | iPhone direct native evidence | Android evidence independently inspected |
| --- | --- | --- |
| I6-SLICE-01 cream child page | Normal/200% min text contrast6.83:1; readable dark copy on cream, correct projected fonts | Normal6.83:1, final capture agrees |
| Cream identity editor/notice | Normal/200% min6.34:1; focused field bottom265.94/500.19 within508, outer0 | Normal6.34:1; field bottom284.44 within474, outer0 |
| Dark child page | Normal/200% min7.61:1; distinct dark scheme and monospace task typography | Normal7.61:1, final capture agrees |
| Dark editor/notice | Normal/200% min8.09:1; focused field bottom265.94/500.19 within508, outer0 | Normal8.09:1; field bottom284.44 within474, outer0 |
| I6-SLICE-02 root exit | Daylight native entry220→clock+28min→native root arrow→Main220; pending handoff consumed | Daylight220.444→220.444 |
| Long Menu exit | Night native entry220→clock+28min→child/editor/search navigation→last Menu Exit Verse→Main220 | Settled283.022→283.022; initial bottom-edge clamp283.733→283.022 documented (<1px) |
| Native root Back | iPhone root-arrow result above | Android hardwareBack283.022→283.022 |
| NR-1 Menu/editor | Fresh native focus: outerY0, viewport top0, visible508; native Done restores896. Menu index opens without focus | Final normal editor IME source-equal evidence; prior Reader/search evidence carried |

Captures and measured supplements: [cream child](evidence/ink-delta-de6d/08-cream-content.png), [cream200%](evidence/ink-delta-de6d/09-cream-content-200.png), [cream editor200%](evidence/ink-delta-de6d/10-cream-editor-200.png), [dark child](evidence/ink-delta-de6d/16-dark-content.png), [dark200%](evidence/ink-delta-de6d/17-dark-content-200.png), [dark editor200%](evidence/ink-delta-de6d/18-dark-editor-200.png), [root return](evidence/ink-delta-de6d/05-root-return-inspect.json), [Menu return](evidence/ink-delta-de6d/22-menu-return-inspect.json), [fresh native event log](evidence/ink-delta-de6d/phone-events.jsonl). At200%, child content wraps and scrolls vertically; focused editor scrolls internally to reveal the field. It does not require the whole form to fit above the keyboard. No Save/Send/Delete/Share was tapped.

## Client operations and Main boundary [C, I]

Independent local runs: [eight browser cases](evidence/ink-delta-de6d/browser-tests.txt) cover root/Menu long returns, both projected palettes and all four typed upload outcomes; [nine Q5 cases](evidence/ink-delta-de6d/q5-tests.txt) cover standard/Reader/Showcase Main comment refresh and 403 during isolated send/edit; [nine Node boundary checks](evidence/ink-delta-de6d/node-tests.txt) cover return validation, one-use semantics, exact TTL, original account, recursive-state stripping, capability mapping and Retry-After seconds/dates. These are isolated tests, not real social mutations.

SR6-06 client copy distinguishes400 invalid bytes,410 expired stage,409 payload mismatch and503 transient. Definite noncommit allows correction; ambiguity retains the original request and draft. Tests prove one POST and no blind resend; Retry-After delays status checking. This does not clear the separate backend real-byte finding SR6-06 in [server review57f162fc](server-review-57f162fc.md). Backend deployment and server repairs are separate gates.

Q5 hides the muted composer, localizes the deadline, retains draft/reply/edit/operation state and removes Edit/Reply while keeping authorized Delete. Fresh authority reopens it; no local timer grants permission. Missing older API fields retain previous behavior. Only MainCommentsSheet and its shared capability/controller/renderer seams change presentation, as approved by **owner Q5 21 Oct**. The other Main delta is the return utility, with unchanged Main account/ten-second restoration checks. No other Main UI difference was found in the scoped source delta.

Both ordinary and fixture builds pass mandatory operations18/18 and freeze9568/9568, Vite and Xcode. Ordinary isolation check passes. [Build receipts](evidence/ink-delta-de6d/build-receipts.json) pin full logs; [legal check](evidence/ink-delta-de6d/legal.txt) has only the four inherited readiness issues, activationAllowed=false. No production deploy, migration or environment change.

## Artifact and preservation receipt

The dev build is **9e024f68 + native1a00**, local composition4d54f19f1. Ordinary ZIP SHA256 **daf18d9f9b502f5a426ab728e1efea67ba11c1430247dafcdd130a0174736996**; isolated fixture ZIP **bcd4001923c6cb28c5967e8efc2f58c5a9f33efe2f7b30bfdd80dfbfccafae3a**. Bundle `com.rorasocial.app`, version1.0.0/build1. Certificate SHA256 **f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4**, entitlements unchanged. [Full artifact manifests](evidence/ink-delta-de6d/artifacts.json), [fixture install](evidence/ink-delta-de6d/fixture-install.json), [ordinary install](evidence/ink-delta-de6d/ordinary-install.json).

Fresh account28 remained **28drafts+3failed**, all31 exact row hashes, durable journal and push hashes unchanged. Journal SHA256 **0ff31d78669cf46835838cfa819323c50aef1098d97c9371021a10e0a23e6419**. [Before](evidence/ink-delta-de6d/before-preservation.json), [immediately before fixture install](evidence/ink-delta-de6d/preinstall-preservation.json), [fresh real storage copy before ordinary restoration](evidence/ink-delta-de6d/fresh-real-preservation.json), [after ordinary install](evidence/ink-delta-de6d/after-ordinary-preservation.json). Private SQLite files stay outside git. No session-token values are exported; authenticated account identity and data continuity are proved, not identical rotating cookie bytes.

Every WDA/build/install gate returned go=true before the action. One fixture install and one ordinary restore were performed; no uninstall, data clearing, account switch or network-setting change. Fixture files verified153/153. An initial32-file Inspector batch timed out; repeating read-only verification with bounded12-file batches succeeded without reinstalling. This was a tooling verification retry, not a product or preservation failure. Ordinary packaging uses `app.rorasocial.com` and site origin `https://rorasocial.com`, with zero fixture markers including the clock control. It may remain as a development build; it is not Stage1 R.

Final ordinary verification: **152/152 installed files match**, origin `capacitor://app.rorasocial.com`, fixture false ([receipt](evidence/ink-delta-de6d/ordinary-installed-assets.json)). App initially restored to Profile; one freshly located native Feed tap returned it to Main Feed. [Final authenticated preservation](evidence/ink-delta-de6d/final-preservation.json) matches all31 rows/durable/push, with zero dialogs, visible896/top0. Private final screenshot was inspected and not published. [WDA and both forwards stopped](evidence/ink-delta-de6d/final-device-status.json). Nothing remains installed from the fixture artifact.

## Carried evidence and scope

Unchanged Reader work/list/Focus and keyboard layout passes carry from31a7 by source equality: work starts at title, continuous reading/Focus returns, list position, discussion field/send inside508px with outer0, Menu search fit, safe48/34 insets and icon targets. ReaderView's only delta separates Delete from Edit under mute. The changed palette CSS affects Command child/editor roles; it does not alter those Reader scroll/keyboard rules. Fresh editor evidence supplements rather than broadens NR-1. Other recipes, Studio and legacy/full command forms still need their own NR-1 coverage.

D1/D2/D5: two configured Ink Verses retain their own identity/scheme through the repaired child/editor surfaces. D3: active-visit return checked against stale admission, path and account defenses. D4: Ink only; no claim for the other eight layouts. D6: read-only command navigation and isolated typed/mute outcomes; not all commands. D7: existing projected presets only, not full Studio saves. D8: palette legibility checked, enlarged Android gap remains. D9: carried principles, no copied Aesthetic assets. D10: approved Q5-only presentation. D11: no new worded utility exceptions; previous accessible44pt checks carry. D12: last-index worded Exit Verse remains; member reachability is carried source/fixture evidence, not a new member phone journey.

MAIN UI TOUCHED: none authored here; reviewed delta includes only approved mute presentation, **owner Q5 21 Oct**, and the permitted return seam.
VERSE DIRECTION: D2/D3/D5/D6/D8/D10 advanced by this scoped C/I/phone delta; D1/D9/D11/D12 unchanged scoped passes carried. No owner acceptance claimed.
NEW SYSTEM: none. No new V18 exception; Exit Verse remains the standing exception.

Skill: `rora-iphone`, local SKILL.md read this turn, WDA16.15.0; exclusive holds, fresh target/hit-test before every native tap, no consequential actions, preservation and final cleanup. No design skill used.

## Handoff

B6-1.04/.05/.06/.16/.24/.25 advanced by scoped review; .08 remains implemented with its unchanged Ink evidence. Full requirement verification across all layouts stays open. Android receives the single I6-SLICE-03 evidence request; it owns ledger updates. Next review can carry every unchanged result here. Server backend repair review and whole-stage delivery remain separate.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/slice-review-de6ddf4a.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/ink-delta-de6d/
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md

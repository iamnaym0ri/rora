# Ink slice: long-visit return correction — 21 October 2026

Task android-address-slice, execution android-mvhpzhwc-fv09e. Addresses I6-SLICE-02 from the exact iMac review of 31a7b2f3cc27b0d4e2c753d8d82aa286717763b8 (review docs d809a36e44bba0633c3007cd8d4b299813dee92a). Ink only; no layout expansion.

## Implementation [C]

A Verse captures a validated, one-use return destination in its mounted route ref. The active visit retains it for its full lifetime, including reading longer than ten minutes. Exit generates a fresh Main restoration timestamp and consumes the destination. The generic pending/external handoff still expires at ten minutes; an expired handoff cannot start a new visit. The active return is never serialized into history or storage.

Path validation, cleaned route state, focus target, exact scroll offset and original Hub account ID are retained. Main's account check and ten-second restoration window are unchanged. Root arrow, Menu Exit Verse and native root Back share the same callback. Main presentation has no new changes.

I6-SLICE-01 and set-8 client repairs are carried unchanged from fb9d6aac8439aa30fdde2c6fedd9897d25f3140d, executable a1c2bd668e2c8e8df2753efee22bd5f55be21f95: cream/dark child-page typography, SR6-06 typed upload outcomes without blind retries, and owner Q5 Main mute. See set8-slice-fix-2026-10-21.md for their exact tests, Android captures and limits. The iMac re-review delta is 31a7b2f3..this publication.

## Verification and phone receipt

I: old31a7 deepLinkRestoreState returns null after28min; new active return retains220/account30/path. Five new Node boundary tests plus eight existing restoration/conversation checks pass13/13. Browser root-arrow and Menu-exit cases pass2/2 with a28min isolated wall-clock advance. ESLint zero errors, three existing verseNav warnings. Only verseNav's legal binding refreshed; activationAllowed=false and four inherited readiness issues remain.

The final receipt below pins executable trees, APK/signing hashes, fresh preservation and focused A16 observations. Browser tests remain I evidence; no owner acceptance is claimed.

## Review scope and limits

Re-review I6-SLICE-01/02 and set8 client items on both phones; carry unchanged Reader/Focus/list/keyboard evidence from31a7 where source equality permits. iMac native1a00/C6-NATIVE-01 remains required. This is development source, not Stage1 release delivery. Backend57f162fc is merged but not deployed by this work; create replay stays paused until backend live. UnitC/D/E, full Studio round-trips, Main-wide coverage and Stage1 acceptance remain open.

MAIN UI TOUCHED: owner Q5 21 Oct only (carried); this turn changes the entry/exit seam only.
VERSE DIRECTION: D3 long-visit exit continuity; D2/D5/D8 palette repair carried with its two-configuration evidence; D10 Main presentation preserved. Evidence C/I initially, A16 supplement below; paired delta review pending.
NEW SYSTEM: none. Existing return routing retained with a visit-scoped lifetime.
V18 exceptions: none added; Exit Verse remains the owner's standing worded exception.
Skill: rora-android-phone, local supplied SKILL.md, for exclusive control, fresh native target inspection and preservation. No new design decision or design skill.

## Installed Android supplement (scoped physical evidence; P2 delta still pending)

Executable/build **9e024f68bca1e37ec993038e94343d72c63cd94e**. Frontend source tree **aa828120be575fff22455dcd67cad65fd947dbae**. Full trees, clocks and hashes: [verification.json](evidence/long-visit/verification.json). Native Android and iOS trees unchanged; backend equals57f162fc. Only the return utility, VerseNav and their test changed under src sincefb9d6aac; SLICE01/Q5/SR6 evidence carries by source equality.

Both fixture and ordinary builds pass operations18/18 and mandatory freeze9568/9568, no bypass. Ordinary prebuild isolation17 also passes. Ordinary APK **bb10c37a5b6ec8056a1321c876ed85e024f8fa145587cb19bf053bbdcd3d132b**; fixture **fbb8f731a525c54cddf5c755ae9394a3e3b85e9bfaf6e7e6b7cf58dacc62e18a**. Signer **2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556**. Package com.rorasocial.app1.0.0/code2. Installed ordinary APK pulled back byte-identical. Scan67 ordinary text assets: zero fixture names/control markers, hostname localhost.

A16/Android16, CSS384×832, DPR2.8125; fixture account1001 in separate WebView origin. Each entry used native touch, a freshly located fixture clock control, then a native exit. The control advances Date.now28minutes and disappears. This proves the elapsed-time condition with physical input; it is not a real28minute wait, timer/background-lifecycle test or iPhone proof.

| Exit | Configuration | Captured Main offset → returned offset (CSS px) |
| --- | --- | --- |
| Root arrow | Daylight Letters, cream | 220.44444 →220.44444 |
| Menu Exit Verse | Night Margins, dark | 283.73334 →283.02222 (bottom clamp below1px); settled repeat283.02222 →283.02222 |
| Native hardware Back at root | Night Margins, dark | 283.02222 →283.02222 |

All returned to Main Joined; no re-entry loop observed in this sequence. Native key/tap records and fresh read-only scroll/clock measurements are in phone-events.jsonl, *-clock.json and screenshots. No text entry or real social mutation. Fixture-generated presence/admission requests stayed in memory; network blocked at the fixture boundary. Earlier Reader/Focus/list/keyboard and child-page contrast evidence is carried, not rerun.

Before/after ordinary account30: **12drafts,0actions**, identical journal **3ad100fcecea82067a53344afc70f6c4bfe55591dee44b1b9844ca9b7e722304**. Session cookies rotated normally. Fresh pre-install checks and check_go succeeded. Ordinary source was restored in place after the fixture. Phone returned to launcher, keyboard closed, lock released, no adb forwards. No owner data was cleared or switched.

B6-1.05/.22 advanced; .04/.06/.07/.08/.16/.24 prior scoped evidence carried. This source is ready for the exact Ink-only client-slice re-review, not independently cleared. I6-SLICE-01/02 remain awaiting iMac delta acceptance; owner acceptance is open.

C:\rw\main-b4\docs\reports\verse-batch6\android\long-visit-slice-2026-10-21.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\long-visit
C:\rw\main-b4\docs\reports\verse-batch6\index.md
C:\rw\main-b4\docs\reports\verse-batch6\ledger.md

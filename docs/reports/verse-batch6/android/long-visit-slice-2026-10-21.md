# Ink slice: long-visit return correction — 21 October 2026

Task android-address-slice, execution android-mvhpzhwc-fv09e. Addresses I6-SLICE-02 from the exact iMac review of 31a7b2f3cc27b0d4e2c753d8d82aa286717763b8 (review docs d809a36e44bba0633c3007cd8d4b299813dee92a). Ink only; no layout expansion.

## Implementation [C]

A Verse captures a validated, one-use return destination in its mounted route ref. The active visit retains it for its full lifetime, including reading longer than ten minutes. Exit generates a fresh Main restoration timestamp and consumes the destination. The generic pending/external handoff still expires at ten minutes; an expired handoff cannot start a new visit. The active return is never serialized into history or storage.

Path validation, cleaned route state, focus target, exact scroll offset and original Hub account ID are retained. Main's account check and ten-second restoration window are unchanged. Root arrow, Menu Exit Verse and native root Back share the same callback. Main presentation has no new changes.

I6-SLICE-01 and set-8 client repairs are carried unchanged from fb9d6aac8439aa30fdde2c6fedd9897d25f3140d, executable a1c2bd668e2c8e8df2753efee22bd5f55be21f95: cream/dark child-page typography, SR6-06 typed upload outcomes without blind retries, and owner Q5 Main mute. See set8-slice-fix-2026-10-21.md for their exact tests, Android captures and limits. The iMac re-review delta is 31a7b2f3..this publication.

## Verification and phone receipt

I: old31a7 deepLinkRestoreState returns null after28min; new active return retains220/account30/path. Five new Node boundary tests plus eight existing restoration/conversation checks pass13/13. Browser root-arrow and Menu-exit cases pass2/2 with a28min isolated wall-clock advance. ESLint zero errors, three existing verseNav warnings. Only verseNav's legal binding refreshed; activationAllowed=false and four inherited readiness issues remain.

The final receipt appended after the build pins executable trees, APK/signing hashes, fresh preservation and focused A16 observations. No physical success is claimed by the above browser tests. No owner acceptance claimed.

## Review scope and limits

Re-review I6-SLICE-01/02 and set8 client items on both phones; carry unchanged Reader/Focus/list/keyboard evidence from31a7 where source equality permits. iMac native1a00/C6-NATIVE-01 remains required. This is development source, not Stage1 release delivery. Backend57f162fc is merged but not deployed by this work; create replay stays paused until backend live. UnitC/D/E, full Studio round-trips, Main-wide coverage and Stage1 acceptance remain open.

MAIN UI TOUCHED: owner Q5 21 Oct only (carried); this turn changes the entry/exit seam only.
VERSE DIRECTION: D3 long-visit exit continuity; D2/D5/D8 palette repair carried with its two-configuration evidence; D10 Main presentation preserved. Evidence C/I initially, A16 supplement below; paired delta review pending.
NEW SYSTEM: none. Existing return routing retained with a visit-scoped lifetime.
V18 exceptions: none added; Exit Verse remains the owner's standing worded exception.
Skill: rora-android-phone, local supplied SKILL.md, for exclusive control, fresh native target inspection and preservation. No new design decision or design skill.

C:\rw\main-b4\docs\reports\verse-batch6\android\long-visit-slice-2026-10-21.md
C:\rw\main-b4\docs\reports\verse-batch6\android\evidence\long-visit

# Aesthetic keyboard dismissal — I6-F-AESTHETIC-01

22 October 2026. Android address-review of iMac #728, client 1a41e69613a1d44c3db769445d5ff09d554f3991. Review fdf160a6e0ed6ffa7ec1e772bea4a7c2a0a60599 and exact supplied report hash verified.

## Implemented [C]

Only the keyboard-state consumer changes. VerseNav now passes its existing useKeyboardInset state to AestheticPhoneShell with the original >80px threshold. Removed the shell's synchronous CSS mirror and duplicate viewport/focus listeners. A viewport event schedules the CSS publisher for the next frame, so the old mirror reads the previous value and can retain it indefinitely. Android native inset reports can arrive without viewport signals. Both now drive the same React state. No publisher, native, Main, CSS, authority, tab route or overlay behavior changed. Only verseNav's existing legal binding refreshed; activationAllowed=false.

## Focused verification [I]

The earlier test wrote the publisher's CSS output before firing events, concealing the race. Updated it to change the visual viewport and exercise the actual publisher. Old source fails both opening and final-scroll dismissal; dismissal specifically retains data-hidden=true after the CSS clears. Corrected source: 6/6 Chromium/WebKit cases pass: opening, final-scroll dismissal without any later focus/resize rescue, next Explore tab, Compose reachable and owning its hidden bar, Post Focus remains hidden. Scoped eslint passes; legal check reports only the four inherited readiness issues.

A16 installation and native dismissal proof pending at this source checkpoint. No paired proof or NR-1 clearance claimed yet. Every #718 correction is CLOSED by #728; all unchanged layout/Studio/operation matrices and live legacy input proof carry. I6-F-LEGACY-01 is retired and was not reopened.

## Limits and direction

L13 remains: no supported position-only stored-image API; reposition is coupled to upload and interrupted binaries may require deliberate reselection. No new serious limitation. Independent corrected-source iPhone verdict, reviewed combinedR, production gates and final phone delivery remain. No owner acceptance.

MAIN UI TOUCHED: none this delta; only prior owner Q5/Q10/Q12 21 Oct carried.
VERSE DIRECTION: D3 navigation recovery, D8 interaction quality; D10 source-equal Main. C/I now; physical supplement follows.
NEW SYSTEM: none. No new V18 word exception.
CONTEXT FILE: C:/rw/main-b4/docs/batch6/agent-context/android.md (same publication).

C:/rw/main-b4/docs/reports/verse-batch6/android/unit-f-aesthetic-2026-10-22.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-f-aesthetic/

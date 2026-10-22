# Aesthetic keyboard dismissal — I6-F-AESTHETIC-01

22 October 2026. Product **d2a386cc1e86b3756e73cd0c338a97115ddad068**; final docs/evidence publication is the relay candidate. Android address-review of iMac #728, client 1a41e69613a1d44c3db769445d5ff09d554f3991. Review fdf160a6e0ed6ffa7ec1e772bea4a7c2a0a60599 and exact supplied report hash verified.

## Implemented [C]

Only the keyboard-state consumer changes. VerseNav now passes its existing useKeyboardInset state to AestheticPhoneShell with the original >80px threshold. Removed the shell's synchronous CSS mirror and duplicate viewport/focus listeners. A viewport event schedules the CSS publisher for the next frame, so the old mirror reads the previous value and can retain it indefinitely. Android native inset reports can arrive without viewport signals. Both now drive the same React state. No publisher, native, Main, CSS, authority, tab route or overlay behavior changed. Only verseNav's existing legal binding refreshed; activationAllowed=false.

## Focused verification [I]

The earlier test wrote the publisher's CSS output before firing events, concealing the race. Updated it to change the visual viewport and exercise the actual publisher. Old source fails both opening and final-scroll dismissal; dismissal specifically retains data-hidden=true after the CSS clears. Corrected source: 6/6 Chromium/WebKit cases pass: opening, final-scroll dismissal without any later focus/resize rescue, next Explore tab, Compose reachable and owning its hidden bar, Post Focus remains hidden. Scoped eslint exits 0 (three warnings on unchanged VerseNav lines); legal check reports only the four inherited readiness issues.

## Android native proof [Android component of P2; C]

Ordinary product **d2a386cc1e86b3756e73cd0c338a97115ddad068**, APK **dc6337f865a6aa3d1a4ed89ddd64cdf5b5891dc678f03a703421375177fdc68e**. Fresh android-build/android-install go=true; one in-place install, existing signer2883ac87. Pulled installed APK equals built APK, all152 packaged assets match dist-mobile, ordinary localhost origin and no fixture markers. Build's mandatory command gate17/18/9603 passes; private-plane artifact/bundle checks pass. No native or backend merge.

A16 SM-A166U/Android16,384x832 CSS, native IME cover358px. Read-only real account30 journey:

| State | Native keyboard | Published inset / shell keyboardOpen | Bottom bar |
|---|---|---|---|
| Arrival | Closed | 0 / false | Visible |
| Empty Search focused | Open | 358 / true | Hidden and inert |
| Native hardware Back | Closed | 0 / false | Visible |
| Close Search | Closed | 0 / false | Visible |
| Next Feed tab | Closed | 0 / false | Visible and native-tappable |
| Compose reached, without re-entry | Closed | 0 / false | Hidden by Compose |
| Empty caption focus / Back | Open then closed | 358/true then0/false | Remains hidden by Compose |
| Close Compose | Closed | 0 / false | Visible |
| Exit Aesthetic | Closed | Main origin /main/verses | Returned correctly |

All outer scrollY measurements0. Search and caption stayed empty and visibly above the IME. No submit/send/post/control mutation, no search history deletion, no draft edit/discard. Android dismissal is hardware Back, not iOS Done: the exact iPhone Done delta remains independent reviewer work. Seven original native captures are under evidence/native; all11 captures have digest/private-path receipts. The focused receipts plus integrity/preservation/source checks total78 passes in verification.json. This is not a new nine-layout matrix, OS font-size proof or owner acceptance.

## Preservation and execution notes [C]

Before and after: account30, **6 drafts / 0 actions**, all six row hashes and whole durable journal unchanged (`2b90d9826c3e69fa5d9bee674c02623c65f74b517f752f8dd77e40c639587740`). Existing local-storage values, sign-in and push cookie hashes unchanged. XSRF cookie hash changed and Pexels cookies appeared during real media reads; no cause beyond these observations is asserted. Original installed APK82d1779a matched the prior receipt. Phone returned through Main Hub to launcher, no keyboard, lock released and no forwards. H1 is not closed by this preservation result.

One selector mistakenly opened the Verse Share sheet rather than Enter. It was closed with no selection/copy/external-share/Send. Exact source trace: VerseEngagementActions opens VerseEngagementHost/ShareSheetModal; opening reads share-card/resolve and calls canonical URL formatting; share/external counting and delivery occur only in action handlers, none activated. The canonical handler performs no persistence. Recorded native actions include the misstep and Close; no share completion claimed. An earlier PowerShell quoting error refused evaluation before any tap. Both are harness mistakes, not product fixes.

A supplementary old Phase2 test failed before reaching its keyboard assertion: expected no search history, found one. Explore and that assertion are unchanged. Its attempted helper update was reverted, and it is outside this correction's focused config. Do not interpret that obsolete scaffold as a new acceptance defect or weaken its assertions. The companion shell compatibility case passes; its keyboard helper now also drives the real publisher. Six main delta cases plus this single case are the scoped green proof; no repeated confirmed matrices.

No paired corrected-source proof or NR-1 clearance is claimed yet. Every #718 correction is CLOSED by #728; all unchanged layout/Studio/operation matrices and live legacy input proof carry. I6-F-LEGACY-01 is retired and was not reopened.

## Limits and direction

L13 remains: no supported position-only stored-image API; reposition is coupled to upload and interrupted binaries may require deliberate reselection. No new serious limitation. Independent corrected-source iPhone verdict, reviewed combinedR, production gates and final phone delivery remain. No owner acceptance.

MAIN UI TOUCHED: none this delta; only prior owner Q5/Q10/Q12 21 Oct carried.
VERSE DIRECTION: D3 navigation recovery, D8 interaction quality; D10 source-equal Main. C/I and Android native proof; corrected-source iPhone verdict pending.
NEW SYSTEM: none. No new V18 word exception.
CONTEXT FILE: C:/rw/main-b4/docs/batch6/agent-context/android.md (same publication).

C:/rw/main-b4/docs/reports/verse-batch6/android/unit-f-aesthetic-2026-10-22.md
C:/rw/main-b4/docs/reports/verse-batch6/android/evidence/unit-f-aesthetic/

## Assembly ordering and review boundary

Board read at completion includes newest ios-source #733 **79221d4155078dd3d8fad16f86b65fc720256ef2** and server-source #723 / server-complete #726 **0381fde8db8534ce417b7d6440653c08803c6242**. The new client-candidate is published after both. Neither source is merged here; server assembly combines their separately owned trees. #736 independently carries the native review by equality. The client keeps integrated8a35c216, with0381's deletion-manifest-only delta for assembly. Native1a00 is unchanged and separate. Independent iPhone re-review is only the Aesthetic consumer delta plus touched navigation isolation; all #728 closed corrections and retired legacy geometry carry. B6-1.26 stays open.

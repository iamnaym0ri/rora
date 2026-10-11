> Archival preparation note. Update033 governs the current stopped-session disposition and bundle publication status.

# Update031 — iPhone cold-launch landscape flash; isolated source correction

Finding IOS-R5-COLD-LAUNCH-LANDSCAPE remains physically OPEN. Installed R5 is unchanged: R73e1f01db954f3ff482d79ee545d76d8c688e412, account28. Owner reports: “cold launch worked but in the first second when the app launches, its in horizontal”. Duration is an owner estimate, not frame-timed. Rotation lock was originally ON and was turned OFF for this journey. Warm rotation in both directions and Home/reopen retained usable portrait; this does not close cold-launch acceptance.

## Cause and correction

R5 Info.plist permits portrait and both landscape orientations in its unqualified launch declaration. The AppDelegate phone callback restricts runtime orientation to portrait. The observed launch-then-correct behavior is consistent with the mismatch; no frame trace identifies whether the landscape frame is the launch storyboard, snapshot or first scene. Apple's orientation-key documentation says the system uses supported orientations and device position to choose initial orientation. Its device-specific key documentation explicitly supports ~iphone and chooses the most specific key.

Isolated source1d51afde6d55e21ca240e12a7ad254ca66c46d09, parent accepted client afe687f6a2f644bf8d8d277c134998f3ec97de11. Frontend715a5604ab60cde35267489b5d658b1dfeeea018; root87fecf8c0e680bb97c5c0814efbd34707fddebd5. Branch ios/c7-portrait-cold-launch, local only. Adds only UISupportedInterfaceOrientations~iphone=[UIInterfaceOrientationPortrait] in rora-frontend/ios/App/App/Info.plist. AppDelegate/SceneDelegate and browser/Android/shared UI remain unchanged. No forced rotation, timeout or overlay.

The existing unqualified array is deliberately unchanged because Capacitor CAPBridgeViewController reads it directly. The iPad-specific four-orientation declaration is also unchanged. This avoids narrowing the iPad bridge mask through a generic portrait-only replacement. Existing app/controller intersection and the phone callback remain in place. The change does not introduce an iOS27-only API or depend on the deprecated callback to describe launch policy.

## Verification and limits

plutil lint and git diff --check PASS. Parsed plist comparison proves the new iPhone-qualified key is the sole semantic change; all prior settings, scene configuration, launch storyboard, generic and iPad arrays are identical. Source-only correction prepared; no replacement app built or installed, no claim that the visible flash is closed. Corrected-build physical rerun must cover sideways cold launch both directions with rotation lock OFF, first-frame/launch-screen behavior, navigation/resume and native presentation dismissal. If a cached launch snapshot persists, investigate it without deleting app data.

Portable format-patch included with exact base and SHA256 in evidence. Not remotely published yet: owner requested finishing the authorized journeys before the consolidated handoff. Route this native-only proposal through coordinator/Android consolidation with other confirmed repairs. Keep R5 installed and continue unaffected journeys. Restore original rotation lock ON after native-presentation checks. No send/upload/inbox mutation/deployment.

References:
- https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/AboutInformationPropertyListFiles.html (device-specific keys)
- https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/iPhoneOSKeys.html (supported orientations and initial orientation)
- https://developer.apple.com/library/archive/technotes/tn2244/_index.html (launch orientation)

# W18 owner iteration6: icon state colors

Base:d84ab74672f84372ea4f584282f699e0db906b33. Source:this containing commit on android/platform-sweep,[skip ci]. No relayhandoff.

Four-file UI delta: inactive mute/deafen icons explicitly white; active states retain red#ff5365. Camera icons white while ON, grey#8e8e98 with VideoOff slash while OFF. Active camera control now has a translucent background so its white icon stays visible. Applied to bottom island, self-profile controls and participant list. Hidden-but-enabled camera thumbnail remains white. Red avatar borders/badges and all previous behaviors retained.

Isolated preview Vite and Gradle build succeeded; one in-place A16 install after check_go. APK3396dab3f7108558f3688ed07696ae540dcf7168683759b9b3293ad1680804f9 installed hash exact.154ordinary/4previewassets byte-exact. Native taps and read-only computed colors confirm white255,255,255 inactive audio/active camera; red255,83,101 active audio; grey142,142,152 inactive camera in island and list. Screenshotsactive.png/inactive.png. No full tests/lint/hostedCI, per owner design cadence.

Account30mr.jj/6drafts/0actions/mutations unchanged prebuild/preinstall/postinstall; working/journal750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. Phone leftCall list open,oneparticipant,camOFF/micON/deafenOFF. Ownlockreleased01:08:54Z,noforwards. Preview only; real audio/title/profile/lifetime adapters remain pending. No realcalls/media/social/accountdestruction/production.24bound bytes unchanged,activationfalse,unboundmanifestcurrent,BOUND FILES FINAL:no. MAIN:UIapprovedW18;socialdelta0;skills:rora-android-phone;16inheriteduntrackedpreserved.

Evidence:docs/reports/platform-sweep-2026-10/android/evidence/release225-call-owner-iteration6/.

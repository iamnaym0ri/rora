# W18 owner iteration5: red states, defaults and title

Base5c66c8bac8f0fa144197caaa2c867daced9473c0; source containing commit on android/platform-sweep, [skip ci]. Direct owner session; no relay handoff.

## Implemented

Muted/deafened state uses #ff5365 on badges, call-list microphone/deafen icons and active action-island/self-sheet audio controls with translucent red background. Red avatar borders take precedence over speaking green on voice orbs, islands, list, profile sheet and video fallback. Camera-state styling remains as before.

Call-list header is one row: left back arrow,23px title,red24px X. Settings title and red X share the same row. Sheet darkened to rgba(7,7,10,.985). List avatars42px->56px; rows78px high.

Sparkles default ON. Input/output and participant-volume UI default75%. Existing changes persist during a preview call. Audio/gain adapters remain pending, so these are UI defaults at this stage.

Title includes16px pencil,20-character maxlength and submit validation. Shared default helper uses conversation kind, not participant count: group name plus ' call', or initiating username plus ' call' for DM. Long names are shortened to reserve the suffix within20characters. Preview demonstrates Rora call/Alex call. Rename callback has no creator-only UI restriction. Actual authenticated title distribution/persistence for everyone including late joins remains pending integration.

Camera OFF->ON removes its local hidden-feed preference, showing video mode by default. Camera-off joiners remain island-only. Preview and existing room defaults are camera OFF/microphone ON; explicit preview mute/deafen scenarios are deliberate overrides. No real permission/capture or backend behavior changed.

## Build and installed observation

Isolated Vite preview and Gradle assembleDebug succeeded (277Gradle tasks). APK80eee833a46a07ce098b0eb0b766c13e79eea1b847db189036608e208f5d5683, installed hash exact.154ordinary+4previewassets byte-exact. One in-place install; check_go allowed both builds/install. No ordinary build/capsync.

Native A16 taps/read-only DOM show sparklesON,75/75sliders,titlepencil/20maxlength,DM/groupdefaults,redself/peer/liststates,largeravatars and aligned header. Hide local feed then cameraoff/on returns to video mode: immediate camera-reshown receipt predates the effect; following island-red.png and title-limit.json show the resulting background layout. Screenshots menu.png,list-red.png,island-red.png. These are bounded preview observations, not full automated tests or real LiveKit/media proof. Full tests/lint/hostedCI deferred by owner.

## Preservation and limits

Prebuild/preinstall/postinstall values match: account30mr.jj,6drafts,0actions/mutations; working/journal750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. Left4people/0cameras,sparklesON,Call list open with deliberate red local/peer states for review. Ownlockreleased01:03:40Z,no forwards. No realcalls/media/social/accountdestruction.

Still isolated debug preview. Actual profile/banner/friendship/Main/DM navigation, audio/inputgain, shared title transport/persistence and persistent call lifetime remain pending. No release claim. No backend/iOS/contracts/legal-binding/production edits.24bound entries exact; cumulative unbound hashes current,activationAllowed=false,BOUND FILES FINAL:no. MAIN UI TOUCHED:owner-approvedW18. Socialledgerdelta0. Skills:rora-android-phone.16inheriteduntrackedpreserved. No relayhandoff.

Evidence: docs/reports/platform-sweep-2026-10/android/evidence/release225-call-owner-iteration5/.

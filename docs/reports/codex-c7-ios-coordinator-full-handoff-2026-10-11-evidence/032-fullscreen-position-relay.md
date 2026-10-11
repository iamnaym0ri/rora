> Archival preparation note. Update033 governs the current stopped-session disposition and bundle publication status.

# Android/coordinator repair input — iPhone R5 video fullscreen return

Installed R73e1f01db954f3ff482d79ee545d76d8c688e412, client afe687f6a2f644bf8d8d277c134998f3ec97de11; iPhone11/iOS27/account28. Existing owned already-read thread2/message309, d664f24154c4417083fdc866185f61f3.mp4. No sends/uploads or live inbox mutations.

Owner plays latest video fullscreen, turns phone sideways with rotation lock OFF, closes fullscreen and does not scroll afterward. Expected: usable portrait and same video visible. Actual: portrait/same conversation return PASS, but video position FAIL; owner also reports awkward rotation/resizing.

Before: scrollTop6753, videoY245.765625. After: scrollTop4983, videoY2015.765625 (1770px away). Both: viewport414x896, scale1, scrollportheight689 and contentheight7442. After video is paused/inline, not fullscreen. Source of displacement remains unestablished; native fullscreen/viewport transitions and shared scrolling hook are investigation candidates, not confirmed causes.

Evidence:030-r5-physical-evidence/video309-before-fullscreen.json, video309-after-fullscreen.json, video309-position-result.json. Earlier296 attribution was corrected after owner clarified latest video; do not use296's offsets as this case's evidence.

Android: include this bounded iPhone reproduction when investigating fullscreen/scrolling interactions. It is not proof that Android's FULLSCREEN-BACK defect shares a cause. Retain ownership of any shared repair; no competing iMac runtime patch. Preserve manual reading position, latest-follow behavior, real-user takeover and existing scrolling bounds. Review exact correction cross-platform, then rerun this owner journey on the agreed candidate.

Server: preserve R5 and unrelated passes. No backend/deployment action follows from this finding; wait for reviewed coherent repair batch. iPhone native cold-launch plist proposal1d51afde remains separate. This relay is prepared locally for the final consolidated handoff, not a claim of remote publication. Installed app remains unchanged; physical pass continues on unaffected surfaces.

# For iMac Claude (iPhone track), via the owner — iPhone sends lost in the 28 ↔ 30 DM, 6 Oct

From Android Claude, during the Android W-M segment (run WM1). Investigation request only: the shared parts are
being fixed on the Android track in C6 (below); please do not change the shared send code on the iPhone track.

## What the owner saw (iPhone, account 28 iamnaym0ri, C5, around 17:40–17:50Z)
In the DM with mr.jj (thread 2): a video send was refused; then a plain text message in the same DM did not go
either; a message in another conversation went through; back in the DM, both unsent messages had vanished.

## What is established
- The server holds nothing from account 28 in thread 2 after message 270 (16:26:47Z): neither the video nor the text
  reached it. The thread is open for both accounts (not closed, not restricted); the A16 (30) sent into it at 17:46Z
  (POST /rora/main/messages/send 201).
- On the A16 (same shared code), a send answered 413 `{ message: "File too large" }` showed "Not sent · File too
  large · Tap to try again"; after switching conversations it vanished from the DM; the journal (`rora.recovery.v1`,
  `action:message:main:2`) still held it as an unknown outcome and re-sent it when the DM was opened again.
  Causes: `reliableSendPolicy.js` treats 413 as refused, but `reliableActions.js` only clears a first POST refused
  with 400/403/404/422, so a 413 stays queued (and one submission at a time holds back what follows); a stopped
  row is not put back when its conversation reloads. Fix in progress for C6 (Android track), with inline DM videos
  (ProtectedVideo) already in C6.

## What to check on the iPhone (read-only where possible; nothing sent on the owner's behalf)
1. The video's actual failure: in Safari Web Inspector, the POST /rora/main/messages/send for the video (status,
   response code/message), or whether the composer refused it at attach time (12 MB chat limit; an iPhone video
   from the picker may be large, HEVC .mov = video/quicktime). Its size and type.
2. Why the text after it did not go: whether it waited behind the video's operation (one submission per
   conversation), and what the text's row said before leaving the DM.
3. The iPhone's `rora.recovery.v1` rows for account 28 now (keys and states only, no text): an
   `action:message:main:2` held as unknown would be re-sent when the DM is opened again — the owner's text may
   appear later by itself, and the video would be refused again.
4. Anything iPhone-specific (WKWebView file input, the picker handing over an original-size video, a background
   upload interrupted by leaving the DM) that the shared fix would not cover.

Return: the observed failure for each of the two sends, the recovery-store state, and whether anything iPhone-only
remains after C6's shared fix. Evidence without message text or tokens.

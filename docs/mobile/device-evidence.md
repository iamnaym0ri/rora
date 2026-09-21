# Physical-device evidence plan

Status: **not run**. There are no physical phones, Mac builder, recordings,
launch distributions, frame measurements, screen-reader observations or operator
experience acceptance. Do not fill those fields from browser simulation.

Use one current supported iPhone and one Android phone initially, including a
midrange Android if available. Record the actual oldest tested OS separately;
iOS 15 / API 24 are provisional framework floors, not verified coverage. A borrowed
phone or hosted Mac with physical-device access is sufficient for the checkpoint.

## Fixture to finish before measuring

The local stack has three ordinary adult accounts, 60 text posts, a private
owner/member conversation with 10 messages, and an actual compiled Reader Verse
(ID 1, `b2-reading-room`). Its member explicitly accepted an ordinary invitation;
HTTP checks prove member read and owner-only publication. The outsider must not access that
conversation. Feed text privacy currently fails: do not use real private data.
Complete the remaining fixture through ordinary product APIs/UI:

- Enrich the 60-item feed with 12 authorized images and two seekable videos.
- Use the compiled `editorial_journal` / `reader` / `research_archive` Verse and
  its supported default layout; finish 12 works with headings, long text,
  galleries and one downloadable resource. Keep immutable identity/recipe
  contracts and predefined/self-Verse isolation.
- Recheck member/outsider boundaries for private works and resources. The Verse
  itself is public, so public reads must not be incorrectly treated as a denial
  test. Record compiled identity and the actual applied design profile.
- Exercise an owner-only edit and member read, a nested modal/drawer, and the
  existing LiveKit foreground call with both authorized participants.

No static recreation, fake live activity, mock OAuth completion or bypassed media
permission qualifies. Media delivery needs the environment limitation described
in staging/README.md resolved first.

## Minimum technical journeys on each phone

1. Clean install; password login, `/me`, harmless CSRF write. Relaunch, expire or
   revoke the test session, log out, switch owner/member and confirm no previous
   inbox, private views, subscriptions, attachment previews or temporary files.
2. Existing Google or Discord account through the system authentication UI;
   correct return, cancel, expiry, replay, wrong state/attempt, interruption and
   process restart. Never collect reusable credentials in traces.
3. In that **same installation/session**, SSE update/unread reread, suspend/resume,
   airplane-mode recovery and Wi-Fi/cellular change. Check one subscription set;
   use existing receipts to reconcile uncertain sends, not blind retransmission.
4. Private image, video Range seek and resource download as owner/member; outsider
   denial, logout/revocation, cache behavior, bounded byte/memory delivery, and
   file cleanup. Keep CORP/CORS intact. An HTTP client does not enforce WebView CORP.
5. Existing system file input from Messages; progress, cancel, denied/limited
   permission, oversize rejection, JPEG/HEIC orientation and process interruption.
   HEIC handling is not claimed complete. Outbound native share must contain only
   an allowed canonical product link.
6. HTTPS link cold/warm launch, signed-out return, denied access and browser fallback.
   Invitations/previews must not accept membership or claims automatically.
7. Remote push receipt foreground/background/ordinary termination, tap auth check,
   permission denial and Stop test cleanup. Record force-stop/force-quit separately.
8. Foreground LiveKit microphone/camera permission, speaker/earpiece/Bluetooth
   route where available, app switch and rejoin. Background calling, OS incoming
   call UI and native screen share are excluded and require later product choices.

## Experience and profiling

Record model, OS, refresh rate, native build SHA/hash, backend SHA, build mode,
network, exact fixture counts, thermal/power state, and debugging/recording status.
Use the optimized variant for performance judgment. Android debug-signed profiling
may need a publicly trusted test host because non-debug builds ignore user CAs.
Do not compare a debug build's timings with a release-like build as if equivalent.

For each device record five cold starts and ten warm starts. Measure first useful
product screen and network-data completion separately; report raw samples plus
median and p95 (identify the small sample limitation). Capture at least 60 seconds
of sustained feed scrolling and 60 seconds of composer/attachment/reconnect work.
Use Android Perfetto/FrameTimeline and iOS Instruments/Hitches as available;
record frame stalls from traces, never invent FPS from a screen recording.

Film the same feed → Messages → Reader → owner/member → modal → Settings path on
both phones. Check Android Back (top overlay, route, app minimize), available iOS
back navigation, scroll retention, keyboard/caret/send controls, IME composition,
safe areas/system bars/touch targets, enlarged text, screen-reader focus order and
reduced motion. Compare the same fixture in a mobile browser to locate regressions.

Repeated stalls, keyboard-obscured controls, wrong Back behavior, blank states,
private-account crossover or a core journey requiring a desktop workaround block
acceptance. Record reproduction, likely correction, scope and retest build.
Engineering acceptance and the operator's experience review are separate entries.

## Evidence fields

Store sanitized records under `docs/reports/track-b-b2-evidence-2026-09-21/` with
`device`, `os`, `refreshHz`, `appCommit`, `artifactSha256`, `backendCommit`,
`buildMode`, `network`, `fixtureManifest`, `remoteDebugging`, `recordingActive`,
`coldLaunchMs[]`, `warmLaunchMs[]`, `dataCompleteMs[]`, `tracePaths`, `recordingPaths`,
`technicalVerdict`, `experienceVerdict`, and `operatorReview`.
Currently all device/measurement fields are unavailable. Keep cookies, provider
tokens, OAuth codes, signed private URLs and unrelated user data out of artifacts.

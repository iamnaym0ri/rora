# iPhone capability and preserved-draft follow-up

PLATFORM-SWEEP r3 · imac-fix-continue · `imac-mvvleg5i-q3tpw.a1`.

Evidence labels: **P2** = physical iPhone navigation, status-button input and
screenshots; **I** = read-only runtime features, preservation and passive HTTP
observations; **C** = exact source and dependency inspection. Runtime feature
detection does not certify media flow or physical interaction.

## Result and scope

PS-PRIV-API-911: the requested iOS feature checks are recorded for the installed
Rora WKWebView and current iPhone Safari. Both expose the script-transform
interface used by the installed LiveKit 2.17.2 capability predicate. No call,
media permission, peer connection, worker or cryptographic key was created.
This is API-availability evidence, not functional encrypted-media proof.
Calls remain **encrypted in transit and not recorded**. No encryption mode was
changed; DMs remain server-readable.

PS-UX-IOS-704: carry #1438's default/largest-text observations, without repeating
them. The original Close icon has correct geometry; PS-UX-IOS-719 still needs
Android's shared-modal keyboard sizing and stacking correction, and independent
review of native fa7b653b. No client-parity or release pass is supplied here.

PS-FUNC-IOS-717: the exact old tagged draft was restored with its original upload
ID. One native Check image sent a GET and received 404, without a usable status
receipt. The app retains the draft and disables Discard and Publish. Cleanup
of this draft is still pending; no retry, new upload, direct storage erase or discard occurred.
The reviewed receipt route must be available before a later status-first cleanup.

MAIN UI TOUCHED: none this turn. No product edits, build, installation, deployment,
production SQL, environment, store or legal activation change.

## Start-of-turn reconciliation

The queued coordinator note names native 2d7e8fe0 from #1428. Actual current state
is newer: #1438 source `2f5ea072a27f21cf2c1786af13b683bcd01112d2` contains the
native correction `fa7b653b6968f610844ac871e99c05343d09f435`. Its development
composition with client `3eef61b3212a2a24bbebf739abd1d13b20a643ce` is already
installed. No reinstall occurred. The current native source is retained.

Fetched ios/platform-sweep, confirmed local/remote 2f5ea072a and verified all four
validated #1403 artifact hashes at 2d7e8fe07. The five inherited untracked entries
were preserved. Read the complete context and combined #1432–#1439 inbox.
Later Android/server progress was not incorporated or independently reviewed.

Fresh devicectl evidence identifies iPhone 11 (iPhone12,1), iOS 27.0 build 24A437,
Rora 1.0.0(1), and the same installed App container as the a4 receipt. Fresh
account 28/session 200 and all five recovery entries matched before the checks.
Apple's age-range prompt was absent; no age consent choice was made here.

The first WDA test execution timed out enabling UI Automation. The owner then
said "pass entered". The failed test had exited; this turn's waiting launcher
and queued inspection were stopped, and the existing test runner resumed
successfully without building or installing. No shared daemon was restarted.

## 911 evidence

| Feature | Installed Rora WKWebView | Safari 27, neutral HTTPS page |
|---|---|---|
| Secure context | true | true |
| RTCRtpScriptTransform present | true | true |
| Sender/receiver transform properties | true / true | true / true |
| Legacy sender/receiver createEncodedStreams | false / false | false / false |
| Worker, TransformStream, crypto.subtle present | true / true / true | true / true / true |
| LiveKit 2.17.2 capability predicate | true | true |

The unchanged prepared probe is
`evidence/native-r3-age/encoded-transform-probe.js`. Its body reads globals and
properties only. Result timestamps and user agents are in
`evidence/phone-followup-911-717/wkwebview-capabilities.json` and
`safari-capabilities.json`. Both user agents contain the compatibility OS token
18_7; the actual device OS above comes from devicectl. Do not infer support for
an older runtime from that token.

C/source: the exact installed dependency's
`rora-frontend/node_modules/livekit-client/src/e2ee/utils.ts:4` defines the
predicate as either script transforms or legacy sender encoded streams. Version
and source SHA-256 are recorded in `sdk-capability-reference.json`, from the
3eef61b3 exact-lock build snapshot. No dependency was installed or changed.

Safari used one task-owned neutral HTTPS tab. The page load is ordinary browser
navigation; the probe itself performs no network operation. Native input closed
only that test tab afterwards. Existing tabs were not operated on; their titles,
URLs and full screenshots remain private local evidence. Rora was foregrounded
again and its preservation read still matched before the 717 flow.

Limits: no media-frame execution, key exchange, key rotation, multi-party call,
minimum-supported-OS browser matrix or Android result is inferred. No worker
CSP or LiveKit connection integration test ran. The iOS current-runtime subset
of 911 is evidenced; the overall register item and PS-3.25 remain in progress.

## 717 physical follow-up

Native route: Verse Hub → Owned → temporary anShow search → Preview → Enter
existing owner Verse 215 → Verse menu → Content and identity → Add a new work.
No Join or membership change. The restored title exactly matches
`[sweep-test] iPhone media audit 20261029`; original upload ID remains
`ca58256e-0edb-4d0f-9c3c-009accc9efe6`, with no save attempt or staged media.

The client's existing mount handler promotes this unresolved legacy draft into
a non-expiring recovery mutation row (`ShowcaseComposer.jsx:76` at 3eef61b3).
That metadata transition protects the old uncertain upload; it is not a new
upload or saved-work attempt. The explicit Discard control now exists but is
disabled until the uncertainty is resolved. Publish is disabled too.

Native inner scrolling reached Check image. The first bounded helper call only
scrolled; its final state had not tapped the control and the passive network
capture showed no upload-status request. A fresh target read then made exactly
one native Check image tap. Passive Inspector evidence:

- GET `/verses/215/showcase/media/uploads/ca58256e-0edb-4d0f-9c3c-009accc9efe6`
  sent 2026-10-31T02:17:35.091Z, HTTP 404 at 02:17:35.606Z.
- The UI shows "Request failed with status code 404". No validated v2 receipt
  was obtained; this HTTP result does not establish an absent upload.
- The title, upload coordinate and uncertain state are retained. Discard and
  Publish remain disabled; Check image becomes available again, but was not
  retried. Native Close editor and keep draft succeeds.

This is a live compatibility/release dependency, not evidence that the current
client may discard the row. Carry the server's earlier READ ONLY absence proof
at 35a36bb9 separately; it is not substituted into the client's recovery state.
The reviewed new receipt route and client cleanup still need release/live proof.

The passive log contains normal member-entry and command-result telemetry POSTs
from navigation. No media/work/delete mutation, social content or report was
submitted. The ledger records the visit and local metadata change explicitly.
Screens and alerts are evidence of the installed client only, not a server root
cause assertion. A later retry waits for the reviewed route to be available.

## Handoff

Publish ios-work, with 911 iOS feature evidence complete, 704/719 carried and 717
still open with a preserved draft. Server retains the separate native-source
review and release dependencies; Android retains 719 and its pending client
corrections. No new owner decision is requested for these agent/release steps.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
Physical input used the exclusive WDA lock; Inspector supplied read-only state,
API feature detection, geometry and passive network metadata. No headers,
request bodies, credentials or unrelated response contents were persisted.

## Final preservation and cleanup

Account 28/me 200 remains. All five entry value hashes match the start. The other
four rows are byte-identical; only 717's deliberate client recovery metadata
promotion changes its row. Counts are now 1 draft/3 failed actions/1 mutation. The
working and durable journals agree at SHA-256
`241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f`.
The four push-binding hashes also match. No draft text or upload coordinate was
lost, edited or erased.

The temporary search was empty on return. Its overlay initially prevented the
Feed tap; the cleanup script stopped the runner before noticing that overlay.
The next test session timed out enabling UI Automation. The owner supplied the
on-device pass step again; no passcode value entered a tool or report. Native
Close then Feed completed. Final `/main/feed`, BODY focus, no dialog; automation
and both USB forwards are stopped. No owner cleanup step remains. This tooling
stop is not an app defect or a second 717 status attempt.

Fresh local installed-asset reads match the earlier signed composition:
HTML SHA-256 `7df4a62237f9450c1993ca5bb0ef57f7e82c67822a7ba44c443d26b1f67bd335`,
entry SHA-256 `e0c8b5b8e94ca15cb39a186043365cdecb0828e7467b9901e1de19ce975a9da5`.
An initial asset-inspection expression encountered an inline script's empty URL;
filtering empty script sources fixed that read-only helper. No input was replayed.
No accessibility setting changed this turn; a4's restored defaults carry.

`evidence/phone-followup-911-717/receipt.json` records the two runtime probes,
exact source identities, preservation comparisons, one 717 GET 404 and evidence
hashes. This chunk changes documentation/evidence only. All 19 finding objects and
all canonical statuses are unchanged. No migration, binding refresh or test
suite rerun is needed for these observations. The three Vercel guards and legal
activation remain unchanged; no production branch is pushed.

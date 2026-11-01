# Release 2.1 iPhone installation and incomplete smoke receipt

PLATFORM-SWEEP r3 / ios-release / execution `imac-mvx4597b-nnbuh`, retry a2.
Exact release `78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`, inputs #1608/#1617/#1395;
causation `dc6e6285-317a-4ec4-9610-1eb59475a942`. Report base d9cdb577.

**Installed successfully in place; the required image publish/reversal proof is incomplete.**
New P1 **PS-FUNC-IOS-722** records one timed-out create with no outcome receipt.
Do not mark the iPhone release smoke verified or the new ledger entry reversed.
No reinstall, Retry, discard or reupload is needed until the server reconciles
that exact attempt. The task's incomplete-work fallback is a blocked handoff;
the requested next work is server read-only correlation and coordinator routing,
not another phone install or production deploy.

A1 ended blocked #1624 because the phone was in Mail. On the owner retry, fresh
state showed an idle unlocked Rora Feed, account28 and the old R85 bundle URL.
There was no prior R2.1 install marker. The exact saved ZIP and signature matched,
so no app rebuild occurred. Remote refs, the exact release and board state were
checked before mutation; check_go approved WDA start and ios-install with that
state_verified evidence. One devicectl install succeeded. New bundle URL:
`file:///private/var/containers/Bundle/Application/36E85CD1-3822-4F68-9B1B-BFD6B9CF8CB9/App.app/`.
No account, network or legitimate owner data was reset. This supersedes the a1
installation-pending statement retained in checkpoint-receipt.json.

## Exact source and signed build (C)

Fetched R from origin, separately fetched the deploy-verification commit.
All four release artifacts and all three deployment evidence artifacts match
the supplied hashes. R's only frontend change from installed R85b10e22 is
PrivacyInfo.xcprivacy. All42 native files match reviewed35b27392, including after
Capacitor sync.349 legal source bindings match; activationAllowed=false.
Three Vercel deployment guards remain false. Five inherited untracked entries
preserved. No product file edited.

Build from isolated ordinary exact-source snapshot:
`.b6-builds/platform-sweep-release21-78a8a608/source`.
check_go ios-build approved before every build stage. npm ci on exact lock
2105a67b passed; ordinary build:operations18/18, freeze9813/9813,2979 modules, zero private-data bundle findings.
All154 generated web assets are byte-identical to the prior installed R85 build.
Signed Debug1.0.0(1), Xcode26.3/SDK26.2, normal site origin https://rorasocial.com.
Deep/strict signature verification passes; family[1]; Apple sign-in and Declared
Age Range entitlements present. Two inherited AppIntents metadata-skip warnings.

| Artifact | SHA256 |
| --- | --- |
| Signed app ZIP | `62204098e178e3c311140f966110b68020e3a688c9620da467c648dfaee20cb1` |
| Executable | `00f8b4c541015c7b9638ad7c016e81017097e1c8af1dbacb5eb3915ed34c7259` |
| Debug dylib | `c4fa43b08112d3495cf88cc45c2cadf3af3b06427b42cdcff0a9eae2ecbb9809` |
| App privacy manifest | `2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee` |

The signed bundle contains three privacy manifests and an aggregate **15 data
types**, including optional TAKE IT DOWN PhoneNumber (linked, no tracking,
AppFunctionality). App manifest equals the exact source bytes. The installed phone manifest was read through the existing native Filesystem bridge at 01Nov01:11:35Z: exact hash,15 types,PhoneNumber present. All154 installed web assets match. This is a development build, not an App Store archive or validation.

ZIP: `/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-release21-78a8a608/Rora-78a8a608.app.zip`.
This exact artifact was installed once in a2. Do not reinstall on a retry.

## Signed-out page (I, not physical phone evidence)

A task-owned clean iPhone16/iOS26.3 Simulator captured both the live Safari page
at app.rorasocial.com and the exact R2.1 ordinary app. **Both show all three
provider buttons**, with a white Apple button, Apple logo and “Continue with
Apple.” No provider button or consent prompt was tapped; no Apple ID or account
was used. This completes the requested screenshot portion only.

- `signin-web-simulator.png`: live signed-out Safari page.
- `signin-r21-simulator.png`: ordinary exact-R2.1 app in Simulator.
- `simulator-artifact.json`: all154 app webassets match signed phone artifact;
  installed Simulator manifest has the same15-type hash. Gated Simulator-only
  build and install passed. The Simulator is separate from the physical iPhone.

The initial Safari capture showed only Google/Discord. A later capture showed
allthree with no intervention; initial absence did not persist, cause not
established. No persistent web finding or deploy request is raised.
`public-signin-observation.json` preserves both observations and the API's
all-three-available response. One optional Python public GET was403, whereas
normal curl public reads returned200; no authentication or security change.
Desktop Safari WebDriver was disabled; the setting was not changed. Desktop
AppleScript attempts did not return and were cancelled. Simulator initial URL
open timed out during first boot; after boot, ordinary open succeeded.
No screenshot is physical touch proof. The task-owned Simulator was shut down.

## Preservation and physical observations (P2/I)

Fresh account28/me200 reads immediately before and after install agree on all
five original journal rows and push hashes: one message draft, three failed
shares, and the original717 Showcase mutation. Working and durable before hash:
`241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f`.
The postinstall app opened its own profile. Native navigation entered existing
AestheticVerse1/persona1 and an empty composer. Every tap used a fresh screen
and target. File attachment was Inspector setup at the existing NativeFileInput
boundary (I); native picker behavior is not claimed. Caption typing, visibility,
keyboard dismissal and the single Post used native input.

Only-me caption: `[sweep-test] iPhone R2.1 20261101`.
Generated144×144 PNG:422bytes, two coloured rectangles, SHA256
`8057b695656a84ae047134e3807b6336c5723dc2ad4b2ce7c96559934214e714`.
There was no other social action, counterparty or Main post.

## PS-FUNC-IOS-722 — unresolved create and safe stopping point

| UTC 1 November | Observed result |
| --- | --- |
|01:14:15.822378|ONE POST /verses/aesthetic/posts/create sent.|
|01:14:27.826468|Request cancelled after12.004s; no HTTP response, post ID or upload ID.|
|01:14:29.771|Composer shows “Can’t reach Rora” with Retry.|
|01:15:03.314 and01:16:48.518|Two read-only own-list checks:33rows,0 exact-caption matches. JavaScript status200; wire304 cache revalidation both times.|
|01:18:33.545|Final Feed, account28/me200, BODY,0dialogs; original5rows and push hashes unchanged, one additional own sweep draft retained.|

List absence does not prove there is no staged upload, held post or committed
write. No authoritative receipt exists. No Retry, reupload, Remove or discard
was attempted; reversal is **unverified**, not complete. The server-side cause
is unknown; no duplicate or fail-open publication is claimed.

Source at exact R corroborates the recovery gap: axios.jsx:25-29 sets the
12-second default; :175-177 gives each FormData object an Idempotency-Key held
only in a WeakMap. AestheticPhoneComposer.jsx:604 creates fresh FormData and
:617 posts it; :682-686 Retry calls submit again. The saved draft has no durable
operation receipt. verseService.js:13813,13898-13905,13931-13935 only establishes
Reader operation recovery/requestKey; predefined Aesthetic uses the unkeyed
branch. This is distinct from717 Showcase and707 read failures. No product edit
was made. Server/client owners must reconcile against any ongoing R2.2 fix.

The exact new row `draft:aesthetic:1:1:new` is retained with caption,private
visibility and missingFiles=[sweep-test-colours.png]. The generated file is in
this evidence folder. Reattachment would start a new upload: do not do it until
reconciliation. Inspector same-origin navigation returned to Feed without
triggering the dirty-composer discard path; a subsequent native Feed tap and
preservation read confirmed the safe screen. This is not native Back proof.
Final working=durable hash:
`892c1d37e1b2ce7abd10dbaeb795df88eb77c8328e1f621fa53b1bf9120228e3`.
Counts:2drafts/3failed actions/1original717mutation. The extra row is intentional
preservation of an uncertain result, not cleanup. WDA and both forwards stopped;
Simulator already shut down. VoiceOver, text size, networking and account unchanged.

## Next action and limits

Server: correlate the single request read-only using account28,persona1,Verse1,
the UTC window, route, caption and file hash above. Return authoritative
post/upload/hold IDs or verified no-write evidence, plus scoped cleanup steps.
Any production cleanup write must use an owner-granted release. Coordinator:
route722 to the client/server owners and hold release reconciliation until the
benign publish/removal proof and ledger cleanup are complete. After authoritative
recovery input, retry this execution for only the missing work; do not reinstall.

PS-3.11 remains in_progress: physical installation passed, smoke/reversal open.
PS-4.04 remains in_progress: the15-type manifest is now installed and verified;
store archive/validation remains separate. PS-3.16/703 remains open: both requested
signed-out screenshots are complete, no provider or Apple consent tap; login and
O16 deletion/revocation need the separate owner-present step. Never delete28/30.
No owner acceptance, legal activation or seal. No call or user email. No production
SQL/deploy/env change. Unchanged704/719/720 and native031 facets carry by identity.
MAIN UI TOUCHED: none. SKILLS USED: rora-iphone
(/Users/josh/.codex/skills/rora-iphone/SKILL.md); batch SWEEP-SOCIAL authorizes the
single own private generated test image. No store record was created or uploaded.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release21-iphone-receipt.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release21-78a8a608
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

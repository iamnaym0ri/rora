# Release 2.1 iPhone build and installation checkpoint

PLATFORM-SWEEP r3 / ios-release / execution `imac-mvx4597b-nnbuh`.
Exact release: `78a8a6082a7ccdec73fdb8f4ef3a3e542c8904cd`.
Inputs: release-source #1608, deploy-verified #1617, phones-available #1395;
causation `dc6e6285-317a-4ec4-9610-1eb59475a942`.
Report branch ios/platform-sweep, base73465ca1.

**BLOCKED on the phone safe stopping point. Built and independently source-reviewed; physical installation has not happened.** A fresh native
screen at 01Nov00:51Z showed another application (Mail), not an idle Rora screen.
No safe stopping point was established. The user later asked for status; that was not confirmation that the phone was free. An account-preservation Inspector read
found no Rora page and made no mutation. No tap, app activation, install, logout,
account switch, network change, upload or user email followed. Automation stopped.
The task's explicit safe-stopping-point rule blocks the physical install until
the owner leaves the phone unlocked on Rora Feed and confirms it is free.
Requested action: owner: leave the iPhone unlocked on Rora Feed, confirm it is
free for the install, then run `admin retry imac imac-mvx4597b-nnbuh`.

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
AppFunctionality). App manifest equals the exact source bytes. The installed
phone bundle has **not** been updated or verified this turn; this is artifact
proof only. This is a development build, not an App Store archive or validation.

ZIP: `/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-release21-78a8a608/Rora-78a8a608.app.zip`.
Do not rebuild on retry: verify this artifact and use it after a fresh account28
preservation read and check_go ios-install approval.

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

## Preservation, social ledger and limits

No fresh account/draft snapshot could be completed because Rora was not open.
Do not claim today's preservation hashes match. Last confirmed physical receipt
is #1588/#1591, R85b10e22: account28;1draft/3failed actions/1old717mutation;
working=durable hash241c05b48461d8a186eb8ec477ea528a647cdaa22f441384960384dad3360e9f.
That is carried historical evidence, not today's read. No existing recovery row
was touched. The old717 upload ca58256e remains for a separately assigned cleanup.

Social ledger delta: zero. No upload ID or reversal exists for R2.1 yet.
The required one generated Only-me Aesthetic image and its reversal remain
unperformed. Reuse the R2 flow with a new caption and one-attempt/status-first
guards only after the phone is free; never replay post3491 or the old717 upload.

PS-3.11 remains in_progress: installation and live benign proof outstanding.
PS-4.04 remains in_progress:15-type artifact verified; installed/store validation
separate. PS-3.16/703 remains in_progress/open: provider button observation is not
provider login or O16 deletion/revocation. Never use accounts28/30 for deletion.
Unchanged physical704/719/720 and native031 evidence carries by source identity.
No owner acceptance, final store build, legal activation or seal claim.
MAIN UI TOUCHED:none. SKILLS USED:rora-iphone
(`/Users/josh/.codex/skills/rora-iphone/SKILL.md`); batch SWEEP-SOCIAL overrides its
older social-action prohibition, but no social action occurred here.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release21-iphone-receipt.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release21-78a8a608
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md

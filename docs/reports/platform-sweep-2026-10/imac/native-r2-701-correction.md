# PS-PRIV-IOS-701 — search history and personalization correction

PLATFORM-SWEEP r2, `imac-address-ios-review`, execution
`imac-mvtuzw3r-degbg`. Addresses exactly server ios-review **#1157**
(`f6e8819f-4739-47b3-8e9c-8fb6ec712817`) on native source
`107c8d607b29116493612012081edf01b024c3ce`. Worktree base is docs successor
`370c67398a095e890c25e9dd2c9bf6ffe1fe0b88`.

The review report was fetched at
`53088ea50099abb030477836b0fad151cf1dc181`. Its supplied SHA256 matches:
`46cbdcc496b99d597ebc660c9c10a50c8a7aa541c9a972d94fa26a47be54f6f9`.
Criteria carry: Apple privacy manifest/App Review 5.1.1, pinned 28 October2026,
and MASVS-PRIVACY-1 v2.1.0. No wider native or product work is included.

## Correction

Only `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy` changes in product code:

- Added `NSPrivacyCollectedDataTypeSearchHistory`, linked=true, tracking=false,
  purposes AppFunctionality and ProductPersonalization.
- Added ProductPersonalization to ProductInteraction, retaining Analytics and
  AppFunctionality. Corrected its comment to include taste profiles and
  personalized recommendations as well as functionality and analytics.

The server's source evidence resolves the previously open search-retention
question. Independently read the cited files at
`d7b885a1b501aa5c81649660e63da1018d931602`: history defaults on; saved queries
are associated with a persona; search submission updates taste profiles and
records its query in a feed event; recommendation scoring uses the taste
profile. The learning-consent gate does not make collected data disappear from
the declaration. Source hashes and exact boundary references are recorded in
[source-verification.json](evidence/native-r2-701/source-verification.json).
No live database query, search, consent change or user action was performed.

## Verification and carried acceptance

The focused parsed comparison against107c8d607 proves exactly one added type
and one additional purpose; every other entry/field and every non-collection
key is unchanged. `plutil -lint` and `git diff --check` pass. No new API or
required-reason use is introduced. The file has no sourceBinding, so the exact
legal refresh set is empty; activationAllowed=false and all3 Vercel guards stay.

The re-archive uses the allowed `check_go(ios-build)`, Xcode26.3/SDK26.2,
Release and command-local disabled signing. It copies the same native inputs,
dependencies and152 prior ordinary web assets into a separate snapshot. No
frontend build/sync or provisioning change. The committed
[build-inputs.json](evidence/native-r2-701/build-inputs.json) and
[archive-verification.json](evidence/native-r2-701/archive-verification.json)
bind the source, command, outcome and artifact hashes. The built aggregate is
checked for14 types and both corrected purposes, not just a count.

**Result: exit0, ARCHIVE SUCCEEDED**, no compiler warnings/errors reported.
Three bundled manifests aggregate14 types; built SearchHistory has both
required purposes and ProductInteraction has all3. The app manifest matches
source byte-for-byte. Both device families remain[1] and152/152 web assets
equal the prior archive. App executable SHA256:
`83ce33a935d4fcdd3d29b40f1954b1b09f3fd7726052c2178700f0d2230c33e0`.
The exact product diff from107c8d607 is the same single manifest file.

The artifact is **unsigned local verification only**. App Store validation,
signed-entitlement proof, installation and owner acceptance are not claimed.
The server's accepted700 targeting,703 native capability, four original701
additions and territory/binding checks carry from#1157. Their native files
remain unchanged. The next ios-review is scoped to these two corrections and
the rebuilt aggregate, as requested.

PS-PRIV-IOS-701 stays **fixed-unverified**: corrected on source/local archive,
independent delta review and final release reconciliation outstanding. Later
country storage, error-tracker categories and processor/store-form answers
remain the server's explicitly deferred final-release reconciliation; this
patch does not guess them. 703 stays openP0; no age or quiet-hours bridge work.

## Separate L1 publication issue

The prior turn did call post_message with review-pass/server-review for exact
656d99b1. The tool returned `status=published`, ID
`4c2ec47f-3489-47c0-bee1-7e1bfd0daa60`, with note
`already published (same dedup key)`. This dispatch reports no revision2 verdict
and carries the retry directive. Therefore do not treat the old duplicate
receipt as proof that the revision2 scheduling edge was satisfied.

The completed identity proof/report at370c67398 remains valid; no re-review is
needed. This task's final rule permits exactly one ios-source/ios-work handoff,
so no second server-review message is sent here. Coordinator: redispatch the
owed imac-review-server carry for#1151 with a revision2-specific dedup key
(and manifest_rev=2) so its structured verdict reaches the current revision.
This relay publication issue does not block the701 source correction.

## Preservation and remaining work

C: fetched source/hash comparisons and local archive. I/P2: no phone or
both-phone proof. D: no database/production action. O: existing scope honored;
no new acceptance. No WDA, install, OS/account/network change or social action;
ledger delta0, ledger bytes unchanged. Prior account28/ccee4b3f/ZIP527312c1
preservation carries;337 remains removed and717 draft/upload residue untouched.
Five inherited untracked entries preserved. MAIN UI TOUCHED:none. Skills used:none.

O-15/signed Apple login and O-16 isolated deletion/token revocation,031/903
contracts/native implementation and Round3 ASC validation remain outside this
narrow correction. Toolchain decision from370c67398 remains: SDK26.2 only on
this host; first store version no significant-change notice, later notices
through a newer supported toolchain/Cloud/Tahoe Mac. No change to that checklist.
Fresh continuation: [context.md](context.md).

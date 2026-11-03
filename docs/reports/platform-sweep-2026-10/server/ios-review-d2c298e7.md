# iOS review: d2c298e7, release 2.2.5 Universal Links

**REVIEW-PASS on native source `d2c298e715dafa0a30bcee6260f50e8eefd36601`.**
W-06 / PS-FUNC-IOS-741 has an independently reviewed native implementation.
The complete feature remains open pending its website/shared-client changes and
physical proof. No new installed or owner-accepted claim.

PLATFORM-SWEEP r3; task `server-review-ios`; execution
`server-mw1afge2-rliom`; input #1869,
`e7846fe1-f277-4d8a-96c5-56f34566ee0e`. Criteria: MASVS v2.1.0
(PLATFORM, CODE and PRIVACY); Apple Universal Links/privacy requirements pinned
2026-10-28; owner W-06 directive of 3 November. No new policy research or criteria
version change was needed for this code delta.

## Exact scope and recovered baseline

The dispatch note describes the older release 2.1 privacy-only review against
`2f5ea072`. Its validated source and latest standing W-06 directive instead name
this Universal Links delta. Reviewed the exact validated source, within the
assigned native-review task; no product changes or broader implementation work.

The context's historical #1442 review entry was stale. The release 2.1 proposal,
`store-forms.md` and original review at commit
`744cd3914b6f48728c9a29e72c2792490f674b18` establish the later **ios-review PASS
#1600 on `35b27392b4df3f7147fbccf2111988492968991c`**. Its report is
`docs/reports/platform-sweep-2026-10/server/ios-review-35b27392.md` at that commit.
That accepted privacy delta carries; it is not a new finding or an owed review.

Fresh state: local/remote server branch clean at `7a8e993b`; iOS remote exactly
`d2c298e7`; exact source fetched; SSH push dry-run succeeded. Current board inputs
were read together, with no earlier verdict on this source. The older board
query could not recover #1600 (the inbox returns recent messages); its committed
review and applied release receipt provide the durable baseline instead.

The native diff `35b27392..d2c298e7` is **three files, six additions and three
deletions**. Native implementation `0a7ac8fc2c304bfcfe8022a7d4ca9e42eb043e30`
and final source both have tree `258a28115a53d5d4943b8b97312be97325cf438f`,
matching the signed-build receipt. All four supplied artifact hashes match.

## Findings on the changed code

| Path | Review result |
| --- | --- |
| `rora-frontend/ios/App/App/App.entitlements` | Adds only exact `applinks:www.rorasocial.com`. Bare and app hosts remain; every other entitlement is identical, including SIWA, Declared Age Range, push and Keychain groups. No wildcard origin is added to the signed app. |
| `rora-frontend/ios/App/App/SceneDelegate.swift` | Registers Capacitor's cold-start observer before making the window visible. The pinned Capacitor 8.5.2 `CAPSceneDelegateProxy.swift` waits for the first `capacitorViewDidAppear`, then removes its observer and forwards launch URLs/user activities. `CAPBridgeViewController` emits that notification in `viewDidAppear`; AppPlugin retains the resulting event until consumed. Registering before visibility closes the possible missed-appearance window. This is source evidence, not a measured device reproduction. |
| `rora-frontend/ios/rora-build.sh` | Updates its existing signed-entitlement check to require exactly those three domains. The extracted real Python guard accepts the expected set, refuses the old two-domain set, and refuses an extra untrusted domain. No provisioning or build command was executed here. |

Everything from warm URL forwarding through the rest of SceneDelegate's bridge
and outer-scroll implementation is byte-identical to the accepted base. The
project, device family, SDK/dependency pins, ATS settings, URL schemes, native
age bridge and notification extension are unchanged. Existing URL validation,
OAuth isolation, session-bound delivery and acknowledgement behavior carry.
Local SDK source inspection used installed 8.5.2, matching the exact client lock
and native SPM package pin; SDK source hashes are recorded in `checks.json`.

The unchanged privacy manifest parses as 15 types, SHA256
`2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`.
The carried optional TAKE IT DOWN PhoneNumber entry remains linked, not tracking,
App Functionality. The real form's optional contactPhone, server contact_phone,
store-forms §3 and v2 privacy p20 still agree. #1600's accepted decision carries.
No legal binding changes; activationAllowed remains false.

## Verification and its limits

Fresh reviewer command:

```sh
python3 docs/reports/platform-sweep-2026-10/server/evidence/ios-review-d2c298e7/check.py
```

- C: exact artifacts **4/4**, native tree/three-file diff, plist comparison,
  unchanged warm/bridge body, diff-check pass.
- I: existing `nativeLinkOwner.test.mjs` and `deviceIntegration.test.mjs`
  **16/16 pass**, from the exact built client `d90d4f0196a3e44322a6c674221ba878b47995a3`.
  Relative dependencies were copied from that Git object to a disposable directory;
  installed Capacitor Core version was checked against that lock. File hashes and
  Node version are in the receipt. No dependency install, frontend edit or build.
- I: real embedded build entitlement guard **3/3**, including missing-www and
  extra-origin negative controls. Full zsh syntax/build remains the iMac's
  attestation; zsh/Xcode are unavailable here.
- I, carried from iMac: signed native-only Debug build, Xcode26.3/SDK26.2;
  strict signature, exact three domains, team `9W8CN9V8NR`, bundle
  `com.rorasocial.app`, family `[1]`, SIWA/AgeRange, 15 privacy types,
  reused 154/154 client assets. ZIP SHA256
  `fedf60f7764e5ffaa47c89f82b3f0572a20e4cd5b7882847d376587b4f83bba8`.
  Binary/signature were not independently inspected on this server; native tree
  binding was. This is not an archive, distribution validation or install receipt.
- Reviewer setup corrections: initially ran bash syntax check on a zsh script;
  both base and candidate failed under bash. Initially omitted Capacitor Core
  from the copied test environment (15/16, module-not-found). Corrected the
  harness to check only the changed embedded guard and reuse the exact installed
  dependency. Neither failure was a product defect; no native code was changed.
- P2/D: no fresh phone, SQL, production or HTTP check. Association observations
  below are explicitly carried from the hash-verified iMac receipt. No social
  action, email, environment change, deploy or production write. No build/install
  was needed, so no check_go build/install request was made.

## Open work and next consumer

1. **W-06 / 741 remains open overall.** Carried public GETs: bare/app AASA return
   200 JSON and the correct app identifier; www returns 307. The authorized W-06
   package must make both association files return 200 application/json directly
   on www, preserving the share/deep-link routes and `rora_web=1` browser escape.
   Server/Android must coordinate the existing website ownership; no deploy now.
2. Android must add the exact www HTTPS origin to shared native link handling,
   preserving existing path/query rejection. These companions are acknowledged
   package dependencies, not defects in this three-file native implementation.
3. The one iPhone parity pass on the final client source must establish cold/warm
   delivery and visible frames, alongside the scheduled C-731 and keyboard/GIF/
   swipe checks. No phone step before that gate. Current account/drafts/assets
   were not re-read; #1847's R2.2.4 receipt carries only as historical evidence.
4. PS-3.11 and PS-4.04 remain in_progress. PS-PRIV-IOS-701 accepted manifest
   facet carries; no register closure or store readiness is inferred. No native
   source correction requested. Server continuation resumes W-10 from #1872,
   not a second review or replay of already completed work.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: none.
SKILLS USED: none; Git/source inspection and existing local fixtures.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/ios-review-d2c298e7.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/ios-review-d2c298e7/
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/context.md

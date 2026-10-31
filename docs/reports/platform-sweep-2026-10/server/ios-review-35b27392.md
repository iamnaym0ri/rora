# Server ios-review: iMac 35b27392 (release 2.1 privacy manifest), delta from 2f5ea072

- Task: `server-review-ios`, exec `server-mvx0aite-tjmj0`, PLATFORM-SWEEP r3, 31 Oct 2026.
- Input: iMac ios-source #1595, `35b27392b4df3f7147fbccf2111988492968991c` (`ios/platform-sweep`), answering release-findings #1592.
- Base: my REVIEW-PASS #1442 on `2f5ea072`, which carries.
- Criteria: MASVS v2.1.0 (MASVS-PRIVACY) and the Apple privacy manifest / App Privacy definitions (28 Oct 2026).

## Verdict: REVIEW-PASS (ios-review)

**Delta:**
- `2f5ea072` is an ancestor. The **only** non-doc change is `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy`, +13 lines: one `NSPrivacyCollectedDataTypes` entry.
- `App.entitlements` and `App.xcodeproj` are unchanged, and so is every other native file.

**The entry:**
- `NSPrivacyCollectedDataTypePhoneNumber`, Linked **true**, Tracking **false**, purposes **[AppFunctionality]**, with the comment "Optional contact phone supplied with a TAKE IT DOWN request".
- The plist parses: 15 collected types (14 + 1), no duplicate type, `NSPrivacyTracking=false`, no tracking domains, the required-reason API unchanged (FileTimestamp C617.1).
- Manifest sha256 `2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee`, equal to the iMac's packaged-manifest hash.

**Matches actual collection** (R `85b10e22`):
- **The form:** `rora-frontend/src/pages/TakedownRequest.jsx:86` has `Phone (optional)`, `contactPhone`, `type=tel`, 3–40 characters, reachable in the app at `/takedown-request`.
- **The server:** `takedownRequestService.js:107` stores `contact_phone: body.contactPhone ?? null`; migration 06's `contact_phone` CHECKs the length and freezes the field.
- **Linked true is right:** the phone is collected together with the requester's typed name and contact email, so it is tied to that identity.
- **AppFunctionality matches** the purpose the policy gives: handling the request and contacting the requester about it.
- **The email entry** (`EmailAddress`, linked, AppFunctionality) already covers the form's required email.
- **Privacy policy:** v2 p20 says "your email address and, if you choose, a phone number". The served policy plus `release-2-interim` (paragraph 7) disclose the request record.
- **`store-forms.md`:** its §3 table already declares Contact Info / Phone Number (optional TAKE IT DOWN contact) for App Store Connect. Its "new finding for the iMac" note is now resolved, and the note will be updated in the 2.1 assembly docs on the R branch.

**Not re-reviewed (carries from #1442):**
- the Declared Age Range bridge and entitlement;
- the device family [1];
- the Settings scroll hold;
- the Sign in with Apple capability (703 end to end still waits for migration 21 and the iMac's test).

**Mechanical:**
- the iMac's artifacts match: report `dfdc460d…`, native.diff `55551216…`;
- no legally bound file changed;
- `activationAllowed=false`; all three Vercel guards false.
- **Not run here:** the build. The iMac reports an Xcode 26.3 / SDK 26.2 unsigned Debug build succeeded, with 42/42 native inputs exact. rora-Server has no Xcode, so plist validity was checked with Python `plistlib`.

**Next:**
- this ios-source joins release 2.1's next combined store build;
- no phone install is needed for the manifest alone.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/ios-review-35b27392.md

# MAIN-B5 reports

## iMac

- [First server-source independent review](ios/reviews/server-bf9bbc79/review.md): exact `bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16`, **changes required** (packet draft exclusion, atomic failure-report deduplication, concurrent report decisions, private-author contract), plus a migration lock-duration note. 135 existing checks, 6 focused reproductions/controls, 10 portal mount checks and 7 disposable SQL checks.
- Latest native implementation: [`22aff13bda4c04c6ab44bb073c82d0f8015dd77e`](https://github.com/iamnaym0ri/rora/commit/22aff13bda4c04c6ab44bb073c82d0f8015dd77e), [publication branch](https://github.com/iamnaym0ri/rora/tree/ios/main-batch5). Relay `ios-source` identifies the exact publication commit containing these reports.
- [Unit 1 implementation, baseline and verification](ios/unit-1-native-share-links.md).
- [Unit 2 device checkpoint and automation blocker](ios/unit-2-device-checkpoint.md): exact iOS `065b98d8` + client `6476b5b4` development build prepared, archive `13c2eb9f…`; not installed. [Build receipt](ios/unit-2/build-receipt.json) and [preservation](ios/unit-2/preservation-comparison.json).
- [Unit 2 retry: visible XCTest passcode prompt](ios/unit-2-retry-checkpoint.md). Fresh R3/account 28/32 drafts/three failed actions match the earlier journal; prepared artifact unchanged. Native DVT capture now proves the exact OS prerequisite. No rebuild, install or gesture; no post-prompt preservation claim. Owner must authorize the prompt on-device and retry.
- [Unit 2 attempt 3: authorization prompt returns on runner start](ios/unit-2-attempt3-checkpoint.md). Initial native capture showed Feed without the old prompt; starting XCTest recreated it. Fresh R3/account 28 and all 35 journal rows still match. No build/install/input; the revised prerequisite completes authorization while XCTest is active and verifies native capture before retry.
- [Native JS API, server link-contract inputs and direct-landing finding](ios/native-share-contract.md).
- [Baseline receipt](ios/unit-1/baseline.json) · [compiler/policy/source verification](ios/unit-1/verification.json).
- Native share/app handoff source is ready for shared-client integration and independent server review. Associated Domains already exist; final origin/routes/AASA contract is pending. B5-IOS-LINK-01 needs shared-client routing/reveal work.
- iPhone still runs R3. Latest pre-automation inspection: account 28, **32 drafts + 3 failed actions**, identical journal bytes. XCTest again requested OS authorization in attempt 3; no post-prompt comparison claimed. Follow the attempt-3 prerequisite before retrying. No development install or physical gesture/keyboard evidence yet. Final R delivery and owner acceptance remain outstanding.
- Verse-lane files/contact: none.

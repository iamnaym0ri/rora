# Real-keychain probe (iOS Simulator securityd)

Runs `RoraShared/RoraNotificationStore.swift` (the shipping file, at 01a5e36c) with `main.swift` against the
data-protection keychain of an iOS Simulator, which uses the same securityd as the phone. Not a phone run.

    IOS=rora-frontend/ios/App
    xcrun -sdk iphonesimulator swiftc -target x86_64-apple-ios15.0-simulator -o kcprobe \
      $IOS/RoraShared/RoraNotificationStore.swift main.swift \
      -Xlinker -sectcreate -Xlinker __TEXT -Xlinker __entitlements -Xlinker entitlements.plist
    codesign -s - -f kcprobe            # ad hoc; the simulator reads entitlements from __entitlements
    xcrun simctl boot <sim>; xcrun simctl spawn <sim> $PWD/kcprobe semantics
    xcrun simctl spawn <sim> $PWD/kcprobe reset-counter
    # three processes at once:
    xcrun simctl spawn <sim> $PWD/kcprobe stress 3000 p1 & ... p2 & ... p3 &; wait
    xcrun simctl spawn <sim> $PWD/kcprobe read-counter

Run 2026-10-05 20:34-20:35Z, iPhone 17 simulator, iOS 26.3 (23D8133), Xcode 26.3 (17C529), iMac18,3 (x86_64).

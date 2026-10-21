set -e
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-445447c0
A=/Users/josh/Projects/rora-main-b4/.b6-builds/unit-d-review-artifacts
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
"$I" app-state > "$E/pre-profile-app-state.json"
"$I" screenshot "$A/private/pre-profile.png"
"$W" 'return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,fixture:!!window.__B6_DEVICE_FIXTURE__,scale:document.documentElement.style.webkitTextSizeAdjust,viewport:{height:innerHeight,visibleHeight:visualViewport.height},active:document.activeElement.tagName,dialogs:document.querySelectorAll("[role=dialog]").length};' > "$E/pre-profile-screen.json"
xcrun devicectl device info lockState --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output "$E/pre-profile-lock.json"
xcrun devicectl device copy from --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --domain-type appDataContainer --domain-identifier com.rorasocial.app --source Library/WebKit --destination "$A/private/webkit-before-profile" --json-output "$E/copy-before-profile.json"
python3 "$E/verify-storage-copy.py" "$A/private/webkit-before-profile" > "$E/fresh-real-preservation-before-profile.json"

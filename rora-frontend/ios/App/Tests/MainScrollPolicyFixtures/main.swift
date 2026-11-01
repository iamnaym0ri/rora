import Foundation

let local = URL(string: "capacitor://app.rorasocial.com")!
let cases: [(String, Bool)] = [
    ("capacitor://app.rorasocial.com/main", true),
    ("capacitor://app.rorasocial.com/main/feed", true),
    ("capacitor://app.rorasocial.com/main/messages", true),
    ("capacitor://app.rorasocial.com/main/verses", true),
    ("capacitor://app.rorasocial.com/main/overview", true),
    ("capacitor://app.rorasocial.com/main/artwork/preview", true),
    ("capacitor://app.rorasocial.com/profile", true),
    ("capacitor://app.rorasocial.com/profile/iamnaym0ri", true),
    ("capacitor://app.rorasocial.com/profile/other-user?share=1", true),
    ("capacitor://app.rorasocial.com/profile/other-user/", true),
    ("capacitor://app.rorasocial.com/login", false),
    ("capacitor://app.rorasocial.com/app", false),
    ("capacitor://app.rorasocial.com/profile/user/extra", false),
    ("capacitor://app.rorasocial.com/profiles/user", false),
    ("capacitor://app.rorasocial.com/mainly", false),
    ("https://app.rorasocial.com/profile/user", false),
    ("capacitor://elsewhere.example/profile/user", false),
    ("capacitor://app.rorasocial.com:99/profile/user", false),
]
for (text, expected) in cases {
    for isPhone in [true, false] {
        precondition(RoraMainScrollPolicy.holdsOuterOrigin(url: URL(string: text), localURL: local, isPhone: isPhone) == expected, text)
    }
}
let verseCases: [(String, Bool)] = [
    ("capacitor://app.rorasocial.com/verse/quiet-machines-6n89b", true),
    ("capacitor://app.rorasocial.com/verse/reader/profile/28", true),
    ("capacitor://app.rorasocial.com/verse/aesthetics/explore", true),
    ("capacitor://app.rorasocial.com/verse/channels?channel=2", true),
    ("capacitor://app.rorasocial.com/verse/showcase/#work", true),
    ("capacitor://app.rorasocial.com/verse", false),
    ("capacitor://app.rorasocial.com/verse/", false),
    ("capacitor://app.rorasocial.com/verses/reader", false),
    ("capacitor://app.rorasocial.com/verse-settings", false),
    ("capacitor://app.rorasocial.com/showcase/public-wall", false),
    ("https://app.rorasocial.com/verse/reader", false),
    ("capacitor://elsewhere.example/verse/reader", false),
    ("capacitor://app.rorasocial.com:99/verse/reader", false),
]
for (text, expectedOnPhone) in verseCases {
    precondition(RoraMainScrollPolicy.holdsOuterOrigin(url: URL(string: text), localURL: local, isPhone: true) == expectedOnPhone, text)
    precondition(!RoraMainScrollPolicy.holdsOuterOrigin(url: URL(string: text), localURL: local, isPhone: false), "iPad unchanged: \(text)")
}
let settingsCases: [(String, Bool)] = [
    ("capacitor://app.rorasocial.com/settings", true),
    ("capacitor://app.rorasocial.com/settings?section=parentLink", true),
    ("capacitor://app.rorasocial.com/settings#account", true),
    ("capacitor://app.rorasocial.com/settings/extra", false),
    ("capacitor://app.rorasocial.com/settings-other", false),
    ("capacitor://app.rorasocial.com/verse-settings", false),
    ("https://app.rorasocial.com/settings", false),
    ("capacitor://elsewhere.example/settings", false),
    ("capacitor://app.rorasocial.com:99/settings", false),
]
for (text, expectedOnPhone) in settingsCases {
    precondition(RoraMainScrollPolicy.holdsOuterOrigin(url: URL(string: text), localURL: local, isPhone: true) == expectedOnPhone, text)
    precondition(!RoraMainScrollPolicy.holdsOuterOrigin(url: URL(string: text), localURL: local, isPhone: false), "iPad unchanged: \(text)")
}
for isPhone in [true, false] {
    precondition(!RoraMainScrollPolicy.holdsOuterOrigin(url: nil, localURL: local, isPhone: isPhone))
}
print("MainScrollPolicyFixtures: \((cases.count + verseCases.count + settingsCases.count + 1) * 2) passed")

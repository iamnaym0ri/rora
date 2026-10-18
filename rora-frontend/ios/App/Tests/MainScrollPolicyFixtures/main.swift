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
    ("capacitor://app.rorasocial.com/verse/reader/profile/28", false),
    ("capacitor://app.rorasocial.com/verse/reader", false),
    ("capacitor://app.rorasocial.com/settings", false),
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
    precondition(RoraMainScrollPolicy.holdsOuterOrigin(url: URL(string: text), localURL: local) == expected, text)
}
precondition(!RoraMainScrollPolicy.holdsOuterOrigin(url: nil, localURL: local))
print("MainScrollPolicyFixtures: \(cases.count + 1) passed")
